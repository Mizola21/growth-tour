import type http from 'http';
import mongoose from 'mongoose';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { z } from 'zod';
import { ChatMessage } from '../models/chatMessage.model';
import { ChatRoom, type IChatRoom } from '../models/chatRoom.model';
import type { IRole } from '../models/role.model';
import { User } from '../models/user.model';
import { verifyAccessToken } from './jwt';
import { logger } from './logger';

export interface SocketActorData {
  actorType: 'admin' | 'visitor';
  userId?: string;
  userName?: string;
  canReply?: boolean;
  guestSessionId?: string;
}

type AckCallback = (response: { ok: boolean; error?: string; data?: unknown }) => void;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const roomIdSchema = z.object({
  roomId: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid roomId'),
});

const chatSendSchema = z
  .object({
    roomId: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid roomId'),
    content: z.string().trim().max(2000).optional().default(''),
    attachment: z
      .object({
        url: z.string().url().nullable().default(null),
        key: z.string().nullable().default(null),
        mimeType: z.string().max(120).nullable().default(null),
      })
      .optional(),
  })
  .refine((data) => Boolean(data.content.length > 0 || data.attachment?.url), {
    message: 'Message content or attachment URL is required',
  });

const chatTypingSchema = z.object({
  roomId: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid roomId'),
  isTyping: z.boolean(),
});

let ioInstance: SocketIOServer | null = null;

export const getIO = (): SocketIOServer | null => ioInstance;

const safeAck = (ack: unknown, payload: { ok: boolean; error?: string; data?: unknown }): void => {
  if (typeof ack === 'function') {
    (ack as AckCallback)(payload);
  }
};

const verifyRoomAccess = async (
  roomId: string,
  actor: SocketActorData
): Promise<{ room: IChatRoom | null; error?: string }> => {
  const room = await ChatRoom.findById(roomId);
  if (!room) {
    return { room: null, error: 'Chat room not found' };
  }

  if (actor.actorType === 'visitor' && room.guestSessionId !== actor.guestSessionId) {
    return { room: null, error: 'Forbidden: You do not own this chat room' };
  }

  return { room };
};

export const initSocketServer = (
  httpServer: http.Server,
  allowedOrigins: string[]
): SocketIOServer => {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  // Hybrid authentication middleware: Admin JWT or Guest UUID session
  io.use(async (socket, next) => {
    try {
      const auth = socket.handshake.auth as {
        token?: unknown;
        guestSessionId?: unknown;
      };

      if (typeof auth?.token === 'string' && auth.token.trim()) {
        const rawToken = auth.token.startsWith('Bearer ')
          ? auth.token.slice(7).trim()
          : auth.token.trim();

        let decoded;
        try {
          decoded = verifyAccessToken(rawToken);
        } catch {
          return next(new Error('Unauthorized: Invalid or expired token'));
        }

        const user = await User.findById(decoded.sub).populate<{ roleId: IRole }>('roleId');
        if (!user || !user.isActive) {
          return next(new Error('Unauthorized: Account unavailable'));
        }

        if (user.passwordChangedAt && decoded.iat) {
          if (decoded.iat * 1000 < user.passwordChangedAt.getTime()) {
            return next(new Error('Unauthorized: Session invalidated by password change'));
          }
        }

        const role = user.roleId;
        if (!role || typeof role !== 'object' || !('slug' in role)) {
          return next(new Error('Forbidden: Role not found'));
        }

        const canRead = role.slug === 'super_admin' || role.permissions?.chats?.read === true;
        if (!canRead) {
          return next(new Error('Forbidden: Missing chats.read permission'));
        }

        const canReply = role.slug === 'super_admin' || role.permissions?.chats?.update === true;
        socket.data.actor = {
          actorType: 'admin',
          userId: user._id.toString(),
          userName: user.name,
          canReply,
        } satisfies SocketActorData;

        return next();
      }

      if (typeof auth?.guestSessionId === 'string' && UUID_REGEX.test(auth.guestSessionId.trim())) {
        socket.data.actor = {
          actorType: 'visitor',
          guestSessionId: auth.guestSessionId.trim(),
        } satisfies SocketActorData;
        return next();
      }

      return next(new Error('Unauthorized: Provide admin token or valid UUID guestSessionId'));
    } catch (err) {
      logger.error({ err }, 'Socket authentication error');
      return next(new Error('Internal authentication error'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const actor = socket.data.actor as SocketActorData;
    // ponytail: per-socket sliding window throttle (single-process memory; move to Redis if scaled horizontally)
    const recentSentTimestamps: number[] = [];

    if (actor.actorType === 'admin') {
      void socket.join('admin:inbox');
      logger.debug({ socketId: socket.id, userId: actor.userId }, 'Admin joined admin:inbox');
    } else {
      logger.debug(
        { socketId: socket.id, guestSessionId: actor.guestSessionId },
        'Guest visitor connected to socket'
      );
    }

    socket.on('chat:join', async (rawPayload: unknown, ack?: unknown) => {
      try {
        const parsed = roomIdSchema.safeParse(rawPayload);
        if (!parsed.success) {
          return safeAck(ack, { ok: false, error: 'Invalid roomId' });
        }

        const { room, error } = await verifyRoomAccess(parsed.data.roomId, actor);
        if (!room) {
          return safeAck(ack, { ok: false, error });
        }

        const roomChannel = `room:${room._id.toString()}`;
        await socket.join(roomChannel);
        return safeAck(ack, { ok: true, data: { roomId: room._id.toString() } });
      } catch (err) {
        logger.error({ err }, 'chat:join failed');
        return safeAck(ack, { ok: false, error: 'Failed to join chat room' });
      }
    });

    socket.on('chat:send', async (rawPayload: unknown, ack?: unknown) => {
      try {
        const now = Date.now();
        while (recentSentTimestamps.length > 0 && now - recentSentTimestamps[0] > 10_000) {
          recentSentTimestamps.shift();
        }
        if (recentSentTimestamps.length >= 20) {
          return safeAck(ack, { ok: false, error: 'Rate limit exceeded. Slow down.' });
        }

        const parsed = chatSendSchema.safeParse(rawPayload);
        if (!parsed.success) {
          return safeAck(ack, {
            ok: false,
            error: parsed.error.issues[0]?.message || 'Invalid message payload',
          });
        }

        if (actor.actorType === 'admin' && !actor.canReply) {
          return safeAck(ack, { ok: false, error: 'Forbidden: Missing chats.update permission' });
        }

        const { room, error } = await verifyRoomAccess(parsed.data.roomId, actor);
        if (!room) {
          return safeAck(ack, { ok: false, error });
        }

        if (room.status === 'closed') {
          return safeAck(ack, { ok: false, error: 'Chat room is already closed' });
        }

        recentSentTimestamps.push(now);

        const senderType = actor.actorType === 'admin' ? 'admin' : 'visitor';
        const message = await ChatMessage.create({
          roomId: room._id,
          senderType,
          senderId: actor.userId ? new mongoose.Types.ObjectId(actor.userId) : null,
          content: parsed.data.content,
          attachment: {
            url: parsed.data.attachment?.url ?? null,
            key: parsed.data.attachment?.key ?? null,
            mimeType: parsed.data.attachment?.mimeType ?? null,
          },
          isRead: false,
          readAt: null,
        });

        const previewText =
          parsed.data.content || (parsed.data.attachment?.url ? '[Lampiran]' : '');

        room.lastMessage = {
          text: previewText.slice(0, 200),
          senderType,
          sentAt: message.createdAt,
        };

        if (senderType === 'visitor') {
          room.unreadByAdmin += 1;
        } else {
          room.unreadByVisitor += 1;
          if (!room.assignedAdminId && actor.userId) {
            room.assignedAdminId = new mongoose.Types.ObjectId(actor.userId);
          }
        }

        await room.save();

        const roomIdStr = room._id.toString();
        const eventPayload = {
          roomId: roomIdStr,
          message: message.toObject(),
          room: {
            _id: roomIdStr,
            status: room.status,
            visitorInfo: room.visitorInfo,
            assignedAdminId: room.assignedAdminId,
            lastMessage: room.lastMessage,
            unreadByAdmin: room.unreadByAdmin,
            unreadByVisitor: room.unreadByVisitor,
          },
        };

        // Broadcast to active room participants and admin inbox without duplicating to sockets in both
        io.to(`room:${roomIdStr}`).to('admin:inbox').emit('chat:new_message', eventPayload);

        return safeAck(ack, { ok: true, data: message.toObject() });
      } catch (err) {
        logger.error({ err }, 'chat:send failed');
        return safeAck(ack, { ok: false, error: 'Failed to send message' });
      }
    });

    socket.on('chat:mark_read', async (rawPayload: unknown, ack?: unknown) => {
      try {
        const parsed = roomIdSchema.safeParse(rawPayload);
        if (!parsed.success) {
          return safeAck(ack, { ok: false, error: 'Invalid roomId' });
        }

        const { room, error } = await verifyRoomAccess(parsed.data.roomId, actor);
        if (!room) {
          return safeAck(ack, { ok: false, error });
        }

        const readAt = new Date();
        const targetSenderType = actor.actorType === 'admin' ? 'visitor' : 'admin';

        await ChatMessage.updateMany(
          { roomId: room._id, senderType: targetSenderType, isRead: false },
          { $set: { isRead: true, readAt } }
        );

        if (actor.actorType === 'admin') {
          room.unreadByAdmin = 0;
        } else {
          room.unreadByVisitor = 0;
        }
        await room.save();

        const roomIdStr = room._id.toString();
        io.to(`room:${roomIdStr}`).to('admin:inbox').emit('chat:read_receipt', {
          roomId: roomIdStr,
          readerType: actor.actorType,
          readAt: readAt.toISOString(),
          unreadByAdmin: room.unreadByAdmin,
          unreadByVisitor: room.unreadByVisitor,
        });

        return safeAck(ack, { ok: true });
      } catch (err) {
        logger.error({ err }, 'chat:mark_read failed');
        return safeAck(ack, { ok: false, error: 'Failed to mark messages as read' });
      }
    });

    socket.on('chat:typing', async (rawPayload: unknown) => {
      try {
        const parsed = chatTypingSchema.safeParse(rawPayload);
        if (!parsed.success) return;

        const roomChannel = `room:${parsed.data.roomId}`;
        if (!socket.rooms.has(roomChannel)) {
          const { room } = await verifyRoomAccess(parsed.data.roomId, actor);
          if (!room) return;
        }

        socket.to(roomChannel).emit('chat:typing', {
          roomId: parsed.data.roomId,
          senderType: actor.actorType,
          isTyping: parsed.data.isTyping,
        });
      } catch (err) {
        logger.debug({ err }, 'chat:typing ignored error');
      }
    });

    socket.on('disconnect', (reason) => {
      logger.debug({ socketId: socket.id, actorType: actor.actorType, reason }, 'Socket disconnected');
    });
  });

  ioInstance = io;
  return io;
};
