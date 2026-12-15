import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ITestimonial extends Document {
  clientName: string;
  clientOrigin: string;
  packageId: Types.ObjectId | null;
  tripDate: Date | null;
  rating: number;
  comment: string;
  photo: {
    url: string | null;
    key: string | null;
  };
  isVisible: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const testimonialSchema = new Schema<ITestimonial>(
  {
    clientName: { type: String, required: true, trim: true },
    clientOrigin: { type: String, default: '', trim: true },
    packageId: { type: Schema.Types.ObjectId, ref: 'TourPackage', default: null },
    tripDate: { type: Date, default: null },
    rating: { type: Number, required: true, min: 1, max: 5, default: 5 },
    comment: { type: String, required: true, trim: true },
    photo: {
      url: { type: String, default: null },
      key: { type: String, default: null },
    },
    isVisible: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Testimonial = mongoose.model<ITestimonial>('Testimonial', testimonialSchema);
export default Testimonial;
