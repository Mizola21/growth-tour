import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { ChatSenderType } from './chatRoom.model';

export interface IChatMessage extends Document {
  roomId: Types.ObjectId;
  senderType: ChatSenderType;
  senderId: Types.ObjectId | null;
  content: string;
  attachment: {
    url: string | null;
    key: string | null;
    mimeType: string | null;
  };
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const chatMessageSchema = new Schema<IChatMessage>(
  {
    roomId: { type: Schema.Types.ObjectId, ref: 'ChatRoom', required: true, index: true },
    senderType: { type: String, enum: ['visitor', 'admin', 'system'], required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    content: { type: String, default: '', trim: true },
    attachment: {
      url: { type: String, default: null },
      key: { type: String, default: null },
      mimeType: { type: String, default: null },
    },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

chatMessageSchema.index({ roomId: 1, createdAt: 1 });

export const ChatMessage = mongoose.model<IChatMessage>('ChatMessage', chatMessageSchema);
export default ChatMessage;
