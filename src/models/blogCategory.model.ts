import mongoose, { Schema, type Document } from 'mongoose';

export interface IBlogCategory extends Document {
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
}

const blogCategorySchema = new Schema<IBlogCategory>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  },
  { timestamps: true }
);

export const BlogCategory = mongoose.model<IBlogCategory>('BlogCategory', blogCategorySchema);
export default BlogCategory;
