import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type ScheduleStatus = 'open' | 'limited' | 'full' | 'closed';

export interface ITourSchedule extends Document {
  packageId: Types.ObjectId;
  departureDate: Date;
  returnDate: Date;
  quota: number;
  bookedSeats: number;
  customPrice: number | null;
  status: ScheduleStatus;
  notes?: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const tourScheduleSchema = new Schema<ITourSchedule>(
  {
    packageId: {
      type: Schema.Types.ObjectId,
      ref: 'TourPackage',
      required: true,
    },
    departureDate: { type: Date, required: true },
    returnDate: { type: Date, required: true },
    quota: { type: Number, required: true, min: 1 },
    bookedSeats: { type: Number, default: 0, min: 0 },
    customPrice: { type: Number, default: null, min: 0 },
    status: {
      type: String,
      enum: ['open', 'limited', 'full', 'closed'],
      default: 'open',
      index: true,
    },
    notes: { type: String, default: '' },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

tourScheduleSchema.index({ packageId: 1, departureDate: 1 });

export const TourSchedule = mongoose.model<ITourSchedule>('TourSchedule', tourScheduleSchema);
export default TourSchedule;
