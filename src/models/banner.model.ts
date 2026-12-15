import mongoose, { Schema, type Document } from 'mongoose';

export interface IBanner extends Document {
  title: string;
  subtitle: string;
  ctaText: string;
  targetUrl: string;
  image: {
    url: string | null;
    key: string | null;
  };
  order: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const bannerSchema = new Schema<IBanner>(
  {
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: '', trim: true },
    ctaText: { type: String, default: '', trim: true },
    targetUrl: { type: String, default: '', trim: true },
    image: {
      url: { type: String, default: null },
      key: { type: String, default: null },
    },
    order: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Banner = mongoose.model<IBanner>('Banner', bannerSchema);
export default Banner;
