import mongoose, { Schema, type Document } from 'mongoose';

export type TripType = 'open_trip' | 'private_trip';

export interface IItineraryItem {
  day: number;
  title: string;
  activities: string[];
  meals?: string;
}

export interface IMeetingPoint {
  name: string;
  time?: string;
}

export interface IMediaRef {
  url: string | null;
  key: string | null;
}

export interface IGalleryItem {
  url: string;
  key: string | null;
  caption?: string;
}

export interface ISeoMeta {
  metaTitle?: string;
  metaDescription?: string;
  keywords: string[];
}

export interface ITourPackage extends Document {
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  destination: string;
  tripType: TripType;
  category: string;
  durationText: string;
  durationDays: number;
  price: number;
  promoPrice: number | null;
  minPax: number;
  highlights: string[];
  itinerary: IItineraryItem[];
  included: string[];
  excluded: string[];
  meetingPoints: IMeetingPoint[];
  thumbnail: IMediaRef;
  gallery: IGalleryItem[];
  seo: ISeoMeta;
  isFeatured: boolean;
  isPublished: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const tourPackageSchema = new Schema<ITourPackage>(
  {
    slug: { type: String, required: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    shortDescription: { type: String, default: '' },
    description: { type: String, default: '' },
    destination: { type: String, required: true, trim: true, index: true },
    tripType: {
      type: String,
      enum: ['open_trip', 'private_trip'],
      required: true,
      index: true,
    },
    category: { type: String, default: 'General', trim: true, index: true },
    durationText: { type: String, required: true, trim: true },
    durationDays: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    promoPrice: { type: Number, default: null, min: 0 },
    minPax: { type: Number, default: 1, min: 1 },
    highlights: { type: [String], default: [] },
    itinerary: {
      type: [
        {
          day: { type: Number, required: true, min: 1 },
          title: { type: String, required: true, trim: true },
          activities: { type: [String], default: [] },
          meals: { type: String, default: '' },
        },
      ],
      default: [],
    },
    included: { type: [String], default: [] },
    excluded: { type: [String], default: [] },
    meetingPoints: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          time: { type: String, default: '' },
        },
      ],
      default: [],
    },
    thumbnail: {
      url: { type: String, default: null },
      key: { type: String, default: null },
    },
    gallery: {
      type: [
        {
          url: { type: String, required: true },
          key: { type: String, default: null },
          caption: { type: String, default: '' },
        },
      ],
      default: [],
    },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
      keywords: { type: [String], default: [] },
    },
    isFeatured: { type: Boolean, default: false, index: true },
    isPublished: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

// Unique slug among active (non-soft-deleted) tour packages
tourPackageSchema.index(
  { slug: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
tourPackageSchema.index({ isPublished: 1, deletedAt: 1, isFeatured: -1, createdAt: -1 });

export const TourPackage = mongoose.model<ITourPackage>('TourPackage', tourPackageSchema);
export default TourPackage;
