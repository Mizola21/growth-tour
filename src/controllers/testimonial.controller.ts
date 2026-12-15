import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Testimonial } from '../models/testimonial.model';
import { sendError, sendPagination, sendSuccess } from '../utils/response';
import { safeDeleteFromR2 } from '../utils/uploader';

export const createTestimonialSchema = z.object({
  clientName: z.string().trim().min(2).max(120),
  clientOrigin: z.string().trim().max(120).optional().default(''),
  packageId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid packageId')
    .nullable()
    .optional()
    .default(null),
  tripDate: z.coerce.date().nullable().optional().default(null),
  rating: z.coerce.number().int().min(1).max(5).default(5),
  comment: z.string().trim().min(5).max(1500),
  photo: z
    .object({
      url: z.string().url().nullable(),
      key: z.string().nullable(),
    })
    .optional()
    .default({ url: null, key: null }),
  isVisible: z.boolean().optional().default(true),
});

export const updateTestimonialSchema = createTestimonialSchema.partial();

export const publicListTestimonials = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const filter: Record<string, unknown> = { isVisible: true };
    if (
      typeof req.query.packageId === 'string' &&
      mongoose.Types.ObjectId.isValid(req.query.packageId)
    ) {
      filter.packageId = req.query.packageId;
    }

    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const items = await Testimonial.find(filter)
      .populate('packageId', 'title slug destination')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return sendSuccess(res, items, 'Testimonials fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminListTestimonials = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.isVisible === 'true' || req.query.isVisible === 'false') {
      filter.isVisible = req.query.isVisible === 'true';
    }

    const [items, total] = await Promise.all([
      Testimonial.find(filter)
        .populate('packageId', 'title slug destination')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Testimonial.countDocuments(filter),
    ]);

    return sendPagination(res, items, { total, page, limit }, 'Testimonials fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminCreateTestimonial = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createTestimonialSchema>;
    const created = await Testimonial.create(payload);
    return sendSuccess(res, created, 'Testimonial created', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminUpdateTestimonial = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid testimonial ID', 400);
    }

    const payload = req.body as z.infer<typeof updateTestimonialSchema>;
    const item = await Testimonial.findById(id);
    if (!item) {
      return sendError(res, 'Testimonial not found', 404);
    }

    const oldPhotoKey = item.photo?.key ?? null;
    Object.assign(item, payload);
    await item.save();

    if (payload.photo !== undefined && oldPhotoKey && oldPhotoKey !== payload.photo.key) {
      safeDeleteFromR2(oldPhotoKey);
    }

    return sendSuccess(res, item, 'Testimonial updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeleteTestimonial = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid testimonial ID', 400);
    }

    const item = await Testimonial.findByIdAndDelete(id);
    if (!item) {
      return sendError(res, 'Testimonial not found', 404);
    }

    safeDeleteFromR2(item.photo?.key);
    return sendSuccess(res, { id }, 'Testimonial deleted');
  } catch (err) {
    return next(err);
  }
};
