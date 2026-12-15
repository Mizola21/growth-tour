import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { TourPackage } from '../models/tourPackage.model';
import { TourSchedule } from '../models/tourSchedule.model';
import { logger } from '../utils/logger';
import { sendError, sendPagination, sendSuccess } from '../utils/response';
import { deleteObjectFromR2 } from '../utils/uploader';

const itineraryItemSchema = z.object({
  day: z.coerce.number().int().min(1),
  title: z.string().trim().min(1),
  activities: z.array(z.string().trim().min(1)).default([]),
  meals: z.string().trim().optional().default(''),
});

const meetingPointSchema = z.object({
  name: z.string().trim().min(1),
  time: z.string().trim().optional().default(''),
});

const mediaRefSchema = z.object({
  url: z.string().url().nullable(),
  key: z.string().nullable(),
});

const galleryItemSchema = z.object({
  url: z.string().url(),
  key: z.string().nullable().default(null),
  caption: z.string().trim().optional().default(''),
});

const seoSchema = z.object({
  metaTitle: z.string().trim().optional().default(''),
  metaDescription: z.string().trim().optional().default(''),
  keywords: z.array(z.string().trim()).default([]),
});

const baseTourPackageSchema = z.object({
  slug: z
    .string()
    .trim()
    .lowercase()
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  title: z.string().trim().min(3).max(160),
  shortDescription: z.string().trim().max(500).optional().default(''),
  description: z.string().optional().default(''),
  destination: z.string().trim().min(2).max(100),
  tripType: z.enum(['open_trip', 'private_trip']),
  category: z.string().trim().min(2).max(80).optional().default('General'),
  durationText: z.string().trim().min(2).max(80),
  durationDays: z.coerce.number().int().min(1),
  price: z.coerce.number().min(0),
  promoPrice: z.coerce.number().min(0).nullable().optional().default(null),
  minPax: z.coerce.number().int().min(1).optional().default(1),
  highlights: z.array(z.string().trim()).optional().default([]),
  itinerary: z.array(itineraryItemSchema).optional().default([]),
  included: z.array(z.string().trim()).optional().default([]),
  excluded: z.array(z.string().trim()).optional().default([]),
  meetingPoints: z.array(meetingPointSchema).optional().default([]),
  thumbnail: mediaRefSchema.optional().default({ url: null, key: null }),
  gallery: z.array(galleryItemSchema).optional().default([]),
  seo: seoSchema.optional().default({ metaTitle: '', metaDescription: '', keywords: [] }),
  isFeatured: z.boolean().optional().default(false),
  isPublished: z.boolean().optional().default(false),
});

export const createTourPackageSchema = baseTourPackageSchema.refine(
  (data) => data.promoPrice === null || data.promoPrice === undefined || data.promoPrice <= data.price,
  {
    message: 'promoPrice cannot exceed regular price',
    path: ['promoPrice'],
  }
);

export const updateTourPackageSchema = baseTourPackageSchema.partial();

const slugify = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const safeDeleteR2Keys = (keys: Array<string | null | undefined>): void => {
  const uniqueKeys = [...new Set(keys.filter((k): k is string => Boolean(k && k.trim())))];
  for (const key of uniqueKeys) {
    void deleteObjectFromR2(key).catch((err) => {
      logger.warn({ err, key }, 'Failed to cleanup tour package media from R2');
    });
  }
};

// ===== ADMIN HANDLERS =====

export const adminListPackages = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.includeDeleted !== 'true') {
      filter.deletedAt = null;
    }

    if (typeof req.query.destination === 'string' && req.query.destination.trim()) {
      filter.destination = new RegExp(escapeRegex(req.query.destination.trim()), 'i');
    }

    if (req.query.tripType === 'open_trip' || req.query.tripType === 'private_trip') {
      filter.tripType = req.query.tripType;
    }

    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      filter.category = new RegExp(escapeRegex(req.query.category.trim()), 'i');
    }

    if (req.query.isPublished === 'true' || req.query.isPublished === 'false') {
      filter.isPublished = req.query.isPublished === 'true';
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [
        { title: regex },
        { destination: regex },
        { slug: regex },
        { shortDescription: regex },
      ];
    }

    const [items, total] = await Promise.all([
      TourPackage.find(filter)
        .sort({ isFeatured: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      TourPackage.countDocuments(filter),
    ]);

    return sendPagination(res, items, { total, page, limit }, 'Tour packages fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminGetPackageById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid tour package ID', 400);
    }

    const pkg = await TourPackage.findById(id).lean();
    if (!pkg) {
      return sendError(res, 'Tour package not found', 404);
    }

    return sendSuccess(res, pkg, 'Tour package fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminCreatePackage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createTourPackageSchema>;
    const slug = payload.slug || slugify(payload.title);

    const existing = await TourPackage.exists({ slug, deletedAt: null });
    if (existing) {
      return sendError(res, 'A tour package with this slug already exists', 409);
    }

    const created = await TourPackage.create({
      ...payload,
      slug,
    });

    return sendSuccess(res, created, 'Tour package created', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminUpdatePackage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid tour package ID', 400);
    }

    const payload = req.body as z.infer<typeof updateTourPackageSchema>;
    const pkg = await TourPackage.findOne({ _id: id, deletedAt: null });
    if (!pkg) {
      return sendError(res, 'Tour package not found', 404);
    }

    const nextPrice = payload.price ?? pkg.price;
    const nextPromoPrice =
      payload.promoPrice !== undefined ? payload.promoPrice : pkg.promoPrice;
    if (nextPromoPrice !== null && nextPromoPrice > nextPrice) {
      return sendError(res, 'promoPrice cannot exceed regular price', 400);
    }

    if (payload.slug && payload.slug !== pkg.slug) {
      const slugConflict = await TourPackage.exists({
        slug: payload.slug,
        deletedAt: null,
        _id: { $ne: pkg._id },
      });
      if (slugConflict) {
        return sendError(res, 'A tour package with this slug already exists', 409);
      }
    }

    const staleKeys: Array<string | null | undefined> = [];

    if (payload.thumbnail !== undefined) {
      const prevThumbKey = pkg.thumbnail?.key;
      if (prevThumbKey && prevThumbKey !== payload.thumbnail.key) {
        staleKeys.push(prevThumbKey);
      }
    }

    if (payload.gallery !== undefined) {
      const nextGalleryKeys = new Set(
        payload.gallery.map((g) => g.key).filter((k): k is string => Boolean(k))
      );
      for (const oldItem of pkg.gallery) {
        if (oldItem.key && !nextGalleryKeys.has(oldItem.key)) {
          staleKeys.push(oldItem.key);
        }
      }
    }

    Object.assign(pkg, payload);
    await pkg.save();

    if (staleKeys.length > 0) {
      safeDeleteR2Keys(staleKeys);
    }

    return sendSuccess(res, pkg, 'Tour package updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeletePackage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid tour package ID', 400);
    }

    const permanent = req.query.permanent === 'true';
    const pkg = await TourPackage.findById(id);
    if (!pkg) {
      return sendError(res, 'Tour package not found', 404);
    }

    if (permanent) {
      const mediaKeys: Array<string | null | undefined> = [
        pkg.thumbnail?.key,
        ...pkg.gallery.map((g) => g.key),
      ];

      await Promise.all([
        TourSchedule.deleteMany({ packageId: pkg._id }),
        pkg.deleteOne(),
      ]);

      safeDeleteR2Keys(mediaKeys);
      return sendSuccess(res, { id, permanent: true }, 'Tour package permanently deleted');
    }

    pkg.deletedAt = new Date();
    pkg.isPublished = false;
    await pkg.save();

    return sendSuccess(res, { id, permanent: false }, 'Tour package moved to trash (soft deleted)');
  } catch (err) {
    return next(err);
  }
};

// ===== PUBLIC HANDLERS =====

export const publicListPackages = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      isPublished: true,
      deletedAt: null,
    };

    if (typeof req.query.destination === 'string' && req.query.destination.trim()) {
      filter.destination = new RegExp(escapeRegex(req.query.destination.trim()), 'i');
    }

    if (req.query.tripType === 'open_trip' || req.query.tripType === 'private_trip') {
      filter.tripType = req.query.tripType;
    }

    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      filter.category = new RegExp(escapeRegex(req.query.category.trim()), 'i');
    }

    if (req.query.featured === 'true') {
      filter.isFeatured = true;
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [
        { title: regex },
        { destination: regex },
        { shortDescription: regex },
        { highlights: regex },
      ];
    }

    const minPrice = req.query.minPrice !== undefined ? Number(req.query.minPrice) : NaN;
    const maxPrice = req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : NaN;
    const priceExprConditions: Record<string, unknown>[] = [];
    const effectivePriceExpr = { $ifNull: ['$promoPrice', '$price'] };

    if (!Number.isNaN(minPrice)) {
      priceExprConditions.push({ $gte: [effectivePriceExpr, minPrice] });
    }
    if (!Number.isNaN(maxPrice)) {
      priceExprConditions.push({ $lte: [effectivePriceExpr, maxPrice] });
    }
    if (priceExprConditions.length > 0) {
      filter.$expr =
        priceExprConditions.length === 1
          ? priceExprConditions[0]
          : { $and: priceExprConditions };
    }

    const sortParam = typeof req.query.sort === 'string' ? req.query.sort : '';
    let sortOption: Record<string, 1 | -1> = { isFeatured: -1, createdAt: -1 };
    if (sortParam === 'price_asc') sortOption = { price: 1 };
    else if (sortParam === 'price_desc') sortOption = { price: -1 };
    else if (sortParam === 'newest') sortOption = { createdAt: -1 };

    const [items, total] = await Promise.all([
      TourPackage.find(filter)
        .select('-__v')
        .sort(sortOption)
        .skip(skip)
        .limit(limit)
        .lean(),
      TourPackage.countDocuments(filter),
    ]);

    return sendPagination(res, items, { total, page, limit }, 'Published tour packages fetched');
  } catch (err) {
    return next(err);
  }
};

export const publicGetPackageBySlug = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const slug = req.params.slug.trim().toLowerCase();
    const pkg = await TourPackage.findOne({
      slug,
      isPublished: true,
      deletedAt: null,
    })
      .select('-__v')
      .lean();

    if (!pkg) {
      return sendError(res, 'Tour package not found', 404);
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const schedules = await TourSchedule.find({
      packageId: pkg._id,
      deletedAt: null,
      status: { $ne: 'closed' },
      departureDate: { $gte: startOfToday },
    })
      .select('-__v')
      .sort({ departureDate: 1 })
      .lean();

    return sendSuccess(
      res,
      {
        ...pkg,
        schedules,
      },
      'Tour package detail fetched'
    );
  } catch (err) {
    return next(err);
  }
};
