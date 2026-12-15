import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ChatMessage } from '../models/chatMessage.model';
import { ChatRoom } from '../models/chatRoom.model';
import { SiteSettings } from '../models/siteSettings.model';
import { TourPackage } from '../models/tourPackage.model';
import { User } from '../models/user.model';
import { sendError, sendPagination, sendSuccess } from '../utils/response';
import { getIO } from '../utils/socket';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const createChatSessionSchema = z.object({
  guestSessionId: z.string().trim().regex(UUID_REGEX, 'Invalid UUID guestSessionId').optional(),
  visitorInfo: z.object({
    name: z.string().trim().min(2, 'Visitor name is required').max(100),
    email: z.string().trim().email().nullable().optional().default(null),
    phone: z.string().trim().max(30).nullable().optional().default(null),
  }),
  packageId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid packageId')
    .nullable()
    .optional()
    .default(null),
});

export const assignChatRoomSchema = z.object({
  adminId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid adminId')
    .nullable()
    .optional(),
});

// ===== PUBLIC HANDLERS =====

export const createOrResumePublicChatSession = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createChatSessionSchema>;
    const guestSessionId = payload.guestSessionId || crypto.randomUUID();

    if (payload.packageId) {
      const pkgExists = await TourPackage.exists({ _id: payload.packageId, deletedAt: null });
      if (!pkgExists) {
        return sendError(res, 'Referenced tour package not found', 404);
      }
    }

    let room = await ChatRoom.findOne({ guestSessionId, status: 'open' })
      .populate('packageId', 'title slug destination')
      .populate('assignedAdminId', 'name avatar');

    let isNew = false;

    if (!room) {
      isNew = true;
      const settings = await SiteSettings.findOne().select('liveChat.welcomeMessage').lean();
      const welcomeText =
        settings?.liveChat?.welcomeMessage ||
        'Halo! Ada paket wisata yang ingin Anda tanyakan hari ini?';

      const createdRoom = await ChatRoom.create({
        guestSessionId,
        visitorInfo: {
          name: payload.visitorInfo.name,
          email: payload.visitorInfo.email ?? null,
          phone: payload.visitorInfo.phone ?? null,
        },
        packageId: payload.packageId ?? null,
        status: 'open',
        lastMessage: {
          text: welcomeText.slice(0, 200),
          senderType: 'system',
          sentAt: new Date(),
        },
      });

      await ChatMessage.create({
        roomId: createdRoom._id,
        senderType: 'system',
        senderId: null,
        content: welcomeText,
        isRead: true,
        readAt: new Date(),
      });

      room = await ChatRoom.findById(createdRoom._id)
        .populate('packageId', 'title slug destination')
        .populate('assignedAdminId', 'name avatar');

      getIO()?.to('admin:inbox').emit('chat:room_created', { room });
    } else {
      // Refresh visitor metadata / context package if provided
      room.visitorInfo.name = payload.visitorInfo.name;
      if (payload.visitorInfo.email !== undefined) {
        room.visitorInfo.email = payload.visitorInfo.email;
      }
      if (payload.visitorInfo.phone !== undefined) {
        room.visitorInfo.phone = payload.visitorInfo.phone;
      }
      if (payload.packageId) {
        room.packageId = new mongoose.Types.ObjectId(payload.packageId);
      }
      await room.save();
    }

    return sendSuccess(
      res,
      { guestSessionId, room, isNew },
      isNew ? 'Chat session started' : 'Chat session resumed',
      isNew ? 201 : 200
    );
  } catch (err) {
    return next(err);
  }
};

export const publicGetRoomMessages = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { roomId } = req.params;
    const guestSessionId = req.header('x-guest-session-id')?.trim();

    if (!mongoose.Types.ObjectId.isValid(roomId)) {
      return sendError(res, 'Invalid roomId', 400);
    }

    if (!guestSessionId || !UUID_REGEX.test(guestSessionId)) {
      return sendError(res, 'Missing or invalid x-guest-session-id header', 401);
    }

    const room = await ChatRoom.findById(roomId).lean();
    if (!room) {
      return sendError(res, 'Chat room not found', 404);
    }

    if (room.guestSessionId !== guestSessionId) {
      return sendError(res, 'Forbidden: Guest session does not match this room', 403);
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      ChatMessage.find({ roomId: room._id })
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ChatMessage.countDocuments({ roomId: room._id }),
    ]);

    return sendPagination(res, messages, { total, page, limit }, 'Chat messages fetched');
  } catch (err) {
    return next(err);
  }
};

// ===== ADMIN HANDLERS =====

export const adminListChatRooms = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.status === 'open' || req.query.status === 'closed') {
      filter.status = req.query.status;
    }

    const [rooms, total] = await Promise.all([
      ChatRoom.find(filter)
        .populate('packageId', 'title slug destination')
        .populate('assignedAdminId', 'name email avatar')
        .sort({ 'lastMessage.sentAt': -1, updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ChatRoom.countDocuments(filter),
    ]);

    return sendPagination(res, rooms, { total, page, limit }, 'Chat rooms fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminGetRoomMessages = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { roomId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(roomId)) {
      return sendError(res, 'Invalid roomId', 400);
    }

    const roomExists = await ChatRoom.exists({ _id: roomId });
    if (!roomExists) {
      return sendError(res, 'Chat room not found', 404);
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      ChatMessage.find({ roomId })
        .populate('senderId', 'name avatar')
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ChatMessage.countDocuments({ roomId }),
    ]);

    return sendPagination(res, messages, { total, page, limit }, 'Chat messages fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminAssignChatRoom = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { roomId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(roomId)) {
      return sendError(res, 'Invalid roomId', 400);
    }

    const payload = (req.body || {}) as z.infer<typeof assignChatRoomSchema>;
    const targetAdminId =
      payload.adminId === undefined ? req.user!.id : payload.adminId;

    if (targetAdminId) {
      const adminExists = await User.exists({ _id: targetAdminId, isActive: true });
      if (!adminExists) {
        return sendError(res, 'Target admin user not found or inactive', 404);
      }
    }

    const room = await ChatRoom.findByIdAndUpdate(
      roomId,
      { $set: { assignedAdminId: targetAdminId ?? null } },
      { new: true }
    )
      .populate('packageId', 'title slug destination')
      .populate('assignedAdminId', 'name email avatar');

    if (!room) {
      return sendError(res, 'Chat room not found', 404);
    }

    getIO()?.to(`room:${roomId}`).to('admin:inbox').emit('chat:room_updated', { room });

    return sendSuccess(res, room, 'Chat room assignment updated');
  } catch (err) {
    return next(err);
  }
};

export const adminCloseChatRoom = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { roomId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(roomId)) {
      return sendError(res, 'Invalid roomId', 400);
    }

    const room = await ChatRoom.findById(roomId);
    if (!room) {
      return sendError(res, 'Chat room not found', 404);
    }

    if (room.status === 'closed') {
      return sendSuccess(res, room, 'Chat room is already closed');
    }

    const now = new Date();
    room.status = 'closed';
    room.closedAt = now;
    room.unreadByAdmin = 0;

    const systemMsg = await ChatMessage.create({
      roomId: room._id,
      senderType: 'system',
      senderId: req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : null,
      content: 'Sesi percakapan telah ditutup oleh admin.',
      isRead: true,
      readAt: now,
    });

    room.lastMessage = {
      text: systemMsg.content,
      senderType: 'system',
      sentAt: now,
    };
    await room.save();

    getIO()?.to(`room:${roomId}`).to('admin:inbox').emit('chat:room_closed', {
      roomId,
      closedAt: now.toISOString(),
      message: systemMsg.toObject(),
    });

    return sendSuccess(res, room, 'Chat room closed');
  } catch (err) {
    return next(err);
  }
};
