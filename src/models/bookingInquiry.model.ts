import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type InquiryType = 'booking_request' | 'general_inquiry';
export type InquiryStatus = 'new' | 'contacted' | 'confirmed' | 'completed' | 'cancelled';

export interface IBookingInquiry extends Document {
  inquiryCode: string;
  type: InquiryType;
  packageId: Types.ObjectId | null;
  scheduleId: Types.ObjectId | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  preferredDate: Date | null;
  paxCount: number;
  message: string;
  status: InquiryStatus;
  adminNotes: string;
  handledBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const bookingInquirySchema = new Schema<IBookingInquiry>(
  {
    inquiryCode: { type: String, required: true, unique: true, trim: true, index: true },
    type: {
      type: String,
      enum: ['booking_request', 'general_inquiry'],
      default: 'booking_request',
      index: true,
    },
    packageId: { type: Schema.Types.ObjectId, ref: 'TourPackage', default: null },
    scheduleId: { type: Schema.Types.ObjectId, ref: 'TourSchedule', default: null },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, lowercase: true, trim: true },
    customerPhone: { type: String, required: true, trim: true },
    preferredDate: { type: Date, default: null },
    paxCount: { type: Number, default: 1, min: 1 },
    message: { type: String, default: '' },
    status: {
      type: String,
      enum: ['new', 'contacted', 'confirmed', 'completed', 'cancelled'],
      default: 'new',
      index: true,
    },
    adminNotes: { type: String, default: '' },
    handledBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

bookingInquirySchema.index({ status: 1, createdAt: -1 });

export const BookingInquiry = mongoose.model<IBookingInquiry>(
  'BookingInquiry',
  bookingInquirySchema
);
export default BookingInquiry;
