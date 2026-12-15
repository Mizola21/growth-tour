import mongoose, { Schema, type Document } from 'mongoose';

export interface IPage extends Document {
  title: string;
  slug: string;
  content: string;
  heroImage: {
    url: string | null;
    key: string | null;
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
  };
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const pageSchema = new Schema<IPage>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    content: { type: String, default: '' },
    heroImage: {
      url: { type: String, default: null },
      key: { type: String, default: null },
    },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
    },
    isPublished: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Page = mongoose.model<IPage>('Page', pageSchema);
export default Page;
