import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IBlog extends Document {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  categoryId: Types.ObjectId | null;
  thumbnail: {
    url: string | null;
    key: string | null;
  };
  tags: string[];
  seo: {
    metaTitle: string;
    metaDescription: string;
  };
  authorId: Types.ObjectId;
  isPublished: boolean;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const blogSchema = new Schema<IBlog>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    excerpt: { type: String, default: '', trim: true },
    content: { type: String, required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'BlogCategory', default: null, index: true },
    thumbnail: {
      url: { type: String, default: null },
      key: { type: String, default: null },
    },
    tags: { type: [String], default: [] },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
    },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isPublished: { type: Boolean, default: false, index: true },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

blogSchema.index({ isPublished: 1, publishedAt: -1 });

export const Blog = mongoose.model<IBlog>('Blog', blogSchema);
export default Blog;
