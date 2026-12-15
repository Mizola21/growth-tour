import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { TripGallery } from '../models/tripGallery.model';
import { sendError, sendPagination, sendSuccess } from '../utils/response';
import { safeDeleteFromR2 } from '../utils/uploader';

export const createTripGallerySchema = z.object({
  title: z.string().trim().min(2).max(160),
  caption: z.string().trim().max(400).optional().default(''),
  mediaType: z.enum(['image', 'video']).default('image'),
  media: z
    .object({
      url: z.string().url().nullable(),
      key: z.string().nullable(),
    })
    .optional()
    .default({ url: null, key: null }),
  videoUrl: z.string().trim().url().nullable().optional().default(null),
  packageId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid packageId')
    .nullable()
    .optional()
    .default(null),
  order: z.coerce.number().int().min(0).optional().default(0),
  isVisible: z.boolean().optional().default(true),
});

export const updateTripGallerySchema = createTripGallerySchema.partial();

export const publicListGalleries = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const filter: Record<string, unknown> = { isVisible: true };
    if (req.query.mediaType === 'image' || req.query.mediaType === 'video') {
      filter.mediaType = req.query.mediaType;
    }
    if (
      typeof req.query.packageId === 'string' &&
      mongoose.Types.ObjectId.isValid(req.query.packageId)
    ) {
      filter.packageId = req.query.packageId;
    }

    const items = await TripGallery.find(filter)
      .populate('packageId', 'title slug destination')
      .sort({ order: 1, createdAt: -1 })
      .lean();

    return sendSuccess(res, items, 'Trip galleries fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminListGalleries = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 24));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.mediaType === 'image' || req.query.mediaType === 'video') {
      filter.mediaType = req.query.mediaType;
    }
    if (req.query.isVisible === 'true' || req.query.isVisible === 'false') {
      filter.isVisible = req.query.isVisible === 'true';
    }

    const [items, total] = await Promise.all([
      TripGallery.find(filter)
        .populate('packageId', 'title slug destination')
        .sort({ order: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      TripGallery.countDocuments(filter),
    ]);

    return sendPagination(res, items, { total, page, limit }, 'Trip galleries fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminCreateGallery = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createTripGallerySchema>;
    const created = await TripGallery.create(payload);
    return sendSuccess(res, created, 'Gallery item created', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminUpdateGallery = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid gallery ID', 400);
    }

    const payload = req.body as z.infer<typeof updateTripGallerySchema>;
    const item = await TripGallery.findById(id);
    if (!item) {
      return sendError(res, 'Gallery item not found', 404);
    }

    const oldMediaKey = item.media?.key ?? null;
    Object.assign(item, payload);
    await item.save();

    if (payload.media !== undefined && oldMediaKey && oldMediaKey !== payload.media.key) {
      safeDeleteFromR2(oldMediaKey);
    }

    return sendSuccess(res, item, 'Gallery item updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeleteGallery = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid gallery ID', 400);
    }

    const item = await TripGallery.findByIdAndDelete(id);
    if (!item) {
      return sendError(res, 'Gallery item not found', 404);
    }

    safeDeleteFromR2(item.media?.key);
    return sendSuccess(res, { id }, 'Gallery item deleted');
  } catch (err) {
    return next(err);
  }
};
