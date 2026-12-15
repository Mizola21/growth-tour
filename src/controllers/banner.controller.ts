import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Banner } from '../models/banner.model';
import { sendError, sendSuccess } from '../utils/response';
import { safeDeleteFromR2 } from '../utils/uploader';

const mediaSchema = z.object({
  url: z.string().url().nullable(),
  key: z.string().nullable(),
});

export const createBannerSchema = z.object({
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().max(300).optional().default(''),
  ctaText: z.string().trim().max(80).optional().default(''),
  targetUrl: z.string().trim().max(500).optional().default(''),
  image: mediaSchema.optional().default({ url: null, key: null }),
  order: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const updateBannerSchema = createBannerSchema.partial();

export const publicListBanners = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const banners = await Banner.find({ isActive: true })
      .sort({ order: 1, createdAt: -1 })
      .lean();
    return sendSuccess(res, banners, 'Active banners fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminListBanners = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const banners = await Banner.find().sort({ order: 1, createdAt: -1 }).lean();
    return sendSuccess(res, banners, 'Banners fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminGetBannerById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid banner ID', 400);
    }

    const banner = await Banner.findById(id).lean();
    if (!banner) {
      return sendError(res, 'Banner not found', 404);
    }

    return sendSuccess(res, banner, 'Banner fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminCreateBanner = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createBannerSchema>;
    const created = await Banner.create(payload);
    return sendSuccess(res, created, 'Banner created', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminUpdateBanner = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid banner ID', 400);
    }

    const payload = req.body as z.infer<typeof updateBannerSchema>;
    const banner = await Banner.findById(id);
    if (!banner) {
      return sendError(res, 'Banner not found', 404);
    }

    const oldKey = banner.image?.key ?? null;
    Object.assign(banner, payload);
    await banner.save();

    if (payload.image !== undefined && oldKey && oldKey !== payload.image.key) {
      safeDeleteFromR2(oldKey);
    }

    return sendSuccess(res, banner, 'Banner updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeleteBanner = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid banner ID', 400);
    }

    const banner = await Banner.findByIdAndDelete(id);
    if (!banner) {
      return sendError(res, 'Banner not found', 404);
    }

    safeDeleteFromR2(banner.image?.key);
    return sendSuccess(res, { id }, 'Banner deleted');
  } catch (err) {
    return next(err);
  }
};
