import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type ChatSenderType = 'visitor' | 'admin' | 'system';
export type ChatRoomStatus = 'open' | 'closed';

export interface IChatRoom extends Document {
  guestSessionId: string;
  visitorInfo: {
    name: string;
    email: string | null;
    phone: string | null;
  };
  packageId: Types.ObjectId | null;
  assignedAdminId: Types.ObjectId | null;
  status: ChatRoomStatus;
  lastMessage: {
    text: string;
    senderType: ChatSenderType;
    sentAt: Date;
  };
  unreadByAdmin: number;
  unreadByVisitor: number;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const chatRoomSchema = new Schema<IChatRoom>(
  {
    guestSessionId: { type: String, required: true, trim: true, index: true },
    visitorInfo: {
      name: { type: String, required: true, trim: true },
      email: { type: String, lowercase: true, trim: true, default: null },
      phone: { type: String, trim: true, default: null },
    },
    packageId: { type: Schema.Types.ObjectId, ref: 'TourPackage', default: null },
    assignedAdminId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    lastMessage: {
      text: { type: String, default: '' },
      senderType: {
        type: String,
        enum: ['visitor', 'admin', 'system'],
        default: 'visitor',
      },
      sentAt: { type: Date, default: Date.now },
    },
    unreadByAdmin: { type: Number, default: 0, min: 0 },
    unreadByVisitor: { type: Number, default: 0, min: 0 },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

chatRoomSchema.index({ status: 1, 'lastMessage.sentAt': -1 });
chatRoomSchema.index({ guestSessionId: 1, status: 1 });

export const ChatRoom = mongoose.model<IChatRoom>('ChatRoom', chatRoomSchema);
export default ChatRoom;
