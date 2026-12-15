import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type GalleryMediaType = 'image' | 'video';

export interface ITripGallery extends Document {
  title: string;
  caption: string;
  mediaType: GalleryMediaType;
  media: {
    url: string | null;
    key: string | null;
  };
  videoUrl: string | null;
  packageId: Types.ObjectId | null;
  order: number;
  isVisible: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const tripGallerySchema = new Schema<ITripGallery>(
  {
    title: { type: String, required: true, trim: true },
    caption: { type: String, default: '', trim: true },
    mediaType: { type: String, enum: ['image', 'video'], required: true, default: 'image' },
    media: {
      url: { type: String, default: null },
      key: { type: String, default: null },
    },
    videoUrl: { type: String, default: null, trim: true },
    packageId: { type: Schema.Types.ObjectId, ref: 'TourPackage', default: null, index: true },
    order: { type: Number, default: 0, index: true },
    isVisible: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const TripGallery = mongoose.model<ITripGallery>('TripGallery', tripGallerySchema);
export default TripGallery;
