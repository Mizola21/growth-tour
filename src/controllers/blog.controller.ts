import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Blog } from '../models/blog.model';
import { BlogCategory } from '../models/blogCategory.model';
import { sendError, sendPagination, sendSuccess } from '../utils/response';
import { safeDeleteFromR2 } from '../utils/uploader';

const slugify = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createBlogCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .lowercase()
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
});

export const updateBlogCategorySchema = createBlogCategorySchema.partial();

export const createBlogSchema = z.object({
  title: z.string().trim().min(3).max(200),
  slug: z
    .string()
    .trim()
    .lowercase()
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  excerpt: z.string().trim().max(500).optional().default(''),
  content: z.string().min(1, 'Content is required'),
  categoryId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid categoryId')
    .nullable()
    .optional()
    .default(null),
  thumbnail: z
    .object({
      url: z.string().url().nullable(),
      key: z.string().nullable(),
    })
    .optional()
    .default({ url: null, key: null }),
  tags: z.array(z.string().trim().min(1)).optional().default([]),
  seo: z
    .object({
      metaTitle: z.string().trim().optional().default(''),
      metaDescription: z.string().trim().optional().default(''),
    })
    .optional()
    .default({ metaTitle: '', metaDescription: '' }),
  isPublished: z.boolean().optional().default(false),
  publishedAt: z.coerce.date().nullable().optional(),
});

export const updateBlogSchema = createBlogSchema.partial();

// ===== BLOG CATEGORIES (ADMIN) =====

export const adminListBlogCategories = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const categories = await BlogCategory.find().sort({ name: 1 }).lean();
    return sendSuccess(res, categories, 'Blog categories fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminCreateBlogCategory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createBlogCategorySchema>;
    const slug = payload.slug || slugify(payload.name);

    const existing = await BlogCategory.exists({ slug });
    if (existing) {
      return sendError(res, 'Blog category slug already exists', 409);
    }

    const created = await BlogCategory.create({ name: payload.name, slug });
    return sendSuccess(res, created, 'Blog category created', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminUpdateBlogCategory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid category ID', 400);
    }

    const payload = req.body as z.infer<typeof updateBlogCategorySchema>;
    const category = await BlogCategory.findById(id);
    if (!category) {
      return sendError(res, 'Blog category not found', 404);
    }

    if (payload.slug && payload.slug !== category.slug) {
      const conflict = await BlogCategory.exists({
        slug: payload.slug,
        _id: { $ne: category._id },
      });
      if (conflict) {
        return sendError(res, 'Blog category slug already exists', 409);
      }
      category.slug = payload.slug;
    }

    if (payload.name !== undefined) {
      category.name = payload.name;
    }

    await category.save();
    return sendSuccess(res, category, 'Blog category updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeleteBlogCategory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid category ID', 400);
    }

    const deleted = await BlogCategory.findByIdAndDelete(id);
    if (!deleted) {
      return sendError(res, 'Blog category not found', 404);
    }

    await Blog.updateMany({ categoryId: deleted._id }, { $set: { categoryId: null } });
    return sendSuccess(res, { id }, 'Blog category deleted');
  } catch (err) {
    return next(err);
  }
};

// ===== BLOGS (ADMIN) =====

export const adminListBlogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.isPublished === 'true' || req.query.isPublished === 'false') {
      filter.isPublished = req.query.isPublished === 'true';
    }
    if (
      typeof req.query.categoryId === 'string' &&
      mongoose.Types.ObjectId.isValid(req.query.categoryId)
    ) {
      filter.categoryId = req.query.categoryId;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ title: regex }, { excerpt: regex }, { tags: regex }];
    }

    const [items, total] = await Promise.all([
      Blog.find(filter)
        .populate('categoryId', 'name slug')
        .populate('authorId', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Blog.countDocuments(filter),
    ]);

    return sendPagination(res, items, { total, page, limit }, 'Blogs fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminGetBlogById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid blog ID', 400);
    }

    const blog = await Blog.findById(id)
      .populate('categoryId', 'name slug')
      .populate('authorId', 'name email')
      .lean();
    if (!blog) {
      return sendError(res, 'Blog post not found', 404);
    }

    return sendSuccess(res, blog, 'Blog post fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminCreateBlog = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createBlogSchema>;
    const slug = payload.slug || slugify(payload.title);

    const existing = await Blog.exists({ slug });
    if (existing) {
      return sendError(res, 'A blog post with this slug already exists', 409);
    }

    if (payload.categoryId) {
      const catExists = await BlogCategory.exists({ _id: payload.categoryId });
      if (!catExists) {
        return sendError(res, 'Blog category not found', 404);
      }
    }

    const publishedAt =
      payload.isPublished ? (payload.publishedAt ?? new Date()) : (payload.publishedAt ?? null);

    const created = await Blog.create({
      ...payload,
      slug,
      authorId: req.user!.id,
      publishedAt,
    });

    return sendSuccess(res, created, 'Blog post created', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminUpdateBlog = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid blog ID', 400);
    }

    const payload = req.body as z.infer<typeof updateBlogSchema>;
    const blog = await Blog.findById(id);
    if (!blog) {
      return sendError(res, 'Blog post not found', 404);
    }

    if (payload.slug && payload.slug !== blog.slug) {
      const conflict = await Blog.exists({ slug: payload.slug, _id: { $ne: blog._id } });
      if (conflict) {
        return sendError(res, 'A blog post with this slug already exists', 409);
      }
    }

    if (payload.categoryId) {
      const catExists = await BlogCategory.exists({ _id: payload.categoryId });
      if (!catExists) {
        return sendError(res, 'Blog category not found', 404);
      }
    }

    const oldThumbKey = blog.thumbnail?.key ?? null;

    Object.assign(blog, payload);
    if (payload.isPublished === true && !blog.publishedAt) {
      blog.publishedAt = new Date();
    }

    await blog.save();

    if (payload.thumbnail !== undefined && oldThumbKey && oldThumbKey !== payload.thumbnail.key) {
      safeDeleteFromR2(oldThumbKey);
    }

    return sendSuccess(res, blog, 'Blog post updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeleteBlog = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid blog ID', 400);
    }

    const blog = await Blog.findByIdAndDelete(id);
    if (!blog) {
      return sendError(res, 'Blog post not found', 404);
    }

    safeDeleteFromR2(blog.thumbnail?.key);
    return sendSuccess(res, { id }, 'Blog post deleted');
  } catch (err) {
    return next(err);
  }
};

// ===== BLOGS (PUBLIC) =====

export const publicListBlogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { isPublished: true };

    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      const catParam = req.query.category.trim();
      if (mongoose.Types.ObjectId.isValid(catParam)) {
        filter.categoryId = catParam;
      } else {
        const cat = await BlogCategory.findOne({ slug: catParam.toLowerCase() })
          .select('_id')
          .lean();
        if (!cat) {
          return sendPagination(res, [], { total: 0, page, limit }, 'Published blogs fetched');
        }
        filter.categoryId = cat._id;
      }
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ title: regex }, { excerpt: regex }, { tags: regex }];
    }

    const [items, total] = await Promise.all([
      Blog.find(filter)
        .select('-content -__v')
        .populate('categoryId', 'name slug')
        .populate('authorId', 'name avatar')
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Blog.countDocuments(filter),
    ]);

    return sendPagination(res, items, { total, page, limit }, 'Published blogs fetched');
  } catch (err) {
    return next(err);
  }
};

export const publicGetBlogBySlug = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const slug = req.params.slug.trim().toLowerCase();
    const blog = await Blog.findOne({ slug, isPublished: true })
      .select('-__v')
      .populate('categoryId', 'name slug')
      .populate('authorId', 'name avatar')
      .lean();

    if (!blog) {
      return sendError(res, 'Blog post not found', 404);
    }

    return sendSuccess(res, blog, 'Blog post fetched');
  } catch (err) {
    return next(err);
  }
};
