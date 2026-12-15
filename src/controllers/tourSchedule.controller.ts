import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { TourPackage } from '../models/tourPackage.model';
import { TourSchedule } from '../models/tourSchedule.model';
import { sendError, sendPagination, sendSuccess } from '../utils/response';

const scheduleBaseSchema = z.object({
  packageId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid packageId'),
  departureDate: z.coerce.date(),
  returnDate: z.coerce.date(),
  quota: z.coerce.number().int().min(1),
  bookedSeats: z.coerce.number().int().min(0).optional().default(0),
  customPrice: z.coerce.number().min(0).nullable().optional().default(null),
  status: z.enum(['open', 'limited', 'full', 'closed']).optional().default('open'),
  notes: z.string().trim().max(500).optional().default(''),
});

export const createTourScheduleSchema = scheduleBaseSchema
  .refine((data) => data.returnDate >= data.departureDate, {
    message: 'returnDate must be on or after departureDate',
    path: ['returnDate'],
  })
  .refine((data) => data.bookedSeats <= data.quota, {
    message: 'bookedSeats cannot exceed quota',
    path: ['bookedSeats'],
  });

export const updateTourScheduleSchema = scheduleBaseSchema.partial();

export const listSchedules = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { deletedAt: null };

    if (typeof req.query.packageId === 'string' && req.query.packageId.trim()) {
      if (!mongoose.Types.ObjectId.isValid(req.query.packageId)) {
        return sendError(res, 'Invalid packageId filter', 400);
      }
      filter.packageId = req.query.packageId;
    }

    if (
      req.query.status === 'open' ||
      req.query.status === 'limited' ||
      req.query.status === 'full' ||
      req.query.status === 'closed'
    ) {
      filter.status = req.query.status;
    }

    if (typeof req.query.fromDate === 'string' && req.query.fromDate.trim()) {
      const fromDate = new Date(req.query.fromDate);
      if (!Number.isNaN(fromDate.getTime())) {
        filter.departureDate = {
          ...(filter.departureDate as Record<string, Date> | undefined),
          $gte: fromDate,
        };
      }
    }

    const [items, total] = await Promise.all([
      TourSchedule.find(filter)
        .populate('packageId', 'title slug destination tripType durationText price promoPrice')
        .sort({ departureDate: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      TourSchedule.countDocuments(filter),
    ]);

    return sendPagination(res, items, { total, page, limit }, 'Tour schedules fetched');
  } catch (err) {
    return next(err);
  }
};

export const getScheduleById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid schedule ID', 400);
    }

    const schedule = await TourSchedule.findOne({ _id: id, deletedAt: null })
      .populate('packageId', 'title slug destination tripType')
      .lean();

    if (!schedule) {
      return sendError(res, 'Tour schedule not found', 404);
    }

    return sendSuccess(res, schedule, 'Tour schedule fetched');
  } catch (err) {
    return next(err);
  }
};

export const createSchedule = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createTourScheduleSchema>;

    const pkgExists = await TourPackage.exists({ _id: payload.packageId, deletedAt: null });
    if (!pkgExists) {
      return sendError(res, 'Target tour package not found', 404);
    }

    const created = await TourSchedule.create(payload);
    return sendSuccess(res, created, 'Tour schedule created', 201);
  } catch (err) {
    return next(err);
  }
};

export const updateSchedule = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid schedule ID', 400);
    }

    const payload = req.body as z.infer<typeof updateTourScheduleSchema>;
    const schedule = await TourSchedule.findOne({ _id: id, deletedAt: null });
    if (!schedule) {
      return sendError(res, 'Tour schedule not found', 404);
    }

    if (payload.packageId) {
      const pkgExists = await TourPackage.exists({ _id: payload.packageId, deletedAt: null });
      if (!pkgExists) {
        return sendError(res, 'Target tour package not found', 404);
      }
    }

    const nextDeparture = payload.departureDate ?? schedule.departureDate;
    const nextReturn = payload.returnDate ?? schedule.returnDate;
    if (nextReturn < nextDeparture) {
      return sendError(res, 'returnDate must be on or after departureDate', 400);
    }

    const nextQuota = payload.quota ?? schedule.quota;
    const nextBooked = payload.bookedSeats ?? schedule.bookedSeats;
    if (nextBooked > nextQuota) {
      return sendError(res, 'bookedSeats cannot exceed quota', 400);
    }

    Object.assign(schedule, payload);
    await schedule.save();

    return sendSuccess(res, schedule, 'Tour schedule updated');
  } catch (err) {
    return next(err);
  }
};

export const deleteSchedule = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid schedule ID', 400);
    }

    const schedule = await TourSchedule.findOne({ _id: id, deletedAt: null });
    if (!schedule) {
      return sendError(res, 'Tour schedule not found', 404);
    }

    schedule.deletedAt = new Date();
    schedule.status = 'closed';
    await schedule.save();

    return sendSuccess(res, { id }, 'Tour schedule deleted');
  } catch (err) {
    return next(err);
  }
};
