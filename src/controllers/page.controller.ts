import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Page } from '../models/page.model';
import { sendError, sendSuccess } from '../utils/response';
import { safeDeleteFromR2 } from '../utils/uploader';

const slugify = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const createPageSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .trim()
    .lowercase()
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  content: z.string().optional().default(''),
  heroImage: z
    .object({
      url: z.string().url().nullable(),
      key: z.string().nullable(),
    })
    .optional()
    .default({ url: null, key: null }),
  seo: z
    .object({
      metaTitle: z.string().trim().optional().default(''),
      metaDescription: z.string().trim().optional().default(''),
    })
    .optional()
    .default({ metaTitle: '', metaDescription: '' }),
  isPublished: z.boolean().optional().default(true),
});

export const updatePageSchema = createPageSchema.partial();

export const publicGetPageBySlug = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const slug = req.params.slug.trim().toLowerCase();
    const page = await Page.findOne({ slug, isPublished: true }).select('-__v').lean();
    if (!page) {
      return sendError(res, 'Page not found', 404);
    }

    return sendSuccess(res, page, 'Page fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminListPages = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const pages = await Page.find().sort({ createdAt: -1 }).lean();
    return sendSuccess(res, pages, 'Pages fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminGetPageById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid page ID', 400);
    }

    const page = await Page.findById(id).lean();
    if (!page) {
      return sendError(res, 'Page not found', 404);
    }

    return sendSuccess(res, page, 'Page fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminCreatePage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createPageSchema>;
    const slug = payload.slug || slugify(payload.title);

    const existing = await Page.exists({ slug });
    if (existing) {
      return sendError(res, 'A page with this slug already exists', 409);
    }

    const created = await Page.create({ ...payload, slug });
    return sendSuccess(res, created, 'Page created', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminUpdatePage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid page ID', 400);
    }

    const payload = req.body as z.infer<typeof updatePageSchema>;
    const page = await Page.findById(id);
    if (!page) {
      return sendError(res, 'Page not found', 404);
    }

    if (payload.slug && payload.slug !== page.slug) {
      const conflict = await Page.exists({ slug: payload.slug, _id: { $ne: page._id } });
      if (conflict) {
        return sendError(res, 'A page with this slug already exists', 409);
      }
    }

    const oldHeroKey = page.heroImage?.key ?? null;
    Object.assign(page, payload);
    await page.save();

    if (payload.heroImage !== undefined && oldHeroKey && oldHeroKey !== payload.heroImage.key) {
      safeDeleteFromR2(oldHeroKey);
    }

    return sendSuccess(res, page, 'Page updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeletePage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid page ID', 400);
    }

    const page = await Page.findByIdAndDelete(id);
    if (!page) {
      return sendError(res, 'Page not found', 404);
    }

    safeDeleteFromR2(page.heroImage?.key);
    return sendSuccess(res, { id }, 'Page deleted');
  } catch (err) {
    return next(err);
  }
};
