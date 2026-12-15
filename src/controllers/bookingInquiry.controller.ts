import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { BookingInquiry } from '../models/bookingInquiry.model';
import { TourPackage } from '../models/tourPackage.model';
import { TourSchedule } from '../models/tourSchedule.model';
import { logger } from '../utils/logger';
import { sendMail } from '../utils/mailer';
import { sendError, sendPagination, sendSuccess } from '../utils/response';

const optionalObjectId = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ObjectId')
  .nullable()
  .optional();

export const createPublicInquirySchema = z.object({
  type: z.enum(['booking_request', 'general_inquiry']).optional().default('booking_request'),
  packageId: optionalObjectId,
  scheduleId: optionalObjectId,
  customerName: z.string().trim().min(2, 'Name is required').max(120),
  customerEmail: z.string().trim().email('Valid email is required'),
  customerPhone: z.string().trim().min(8, 'Phone number is required').max(30),
  preferredDate: z.coerce.date().nullable().optional(),
  paxCount: z.coerce.number().int().min(1).max(200).optional().default(1),
  message: z.string().trim().max(2000).optional().default(''),
});

export const updateInquirySchema = z.object({
  status: z.enum(['new', 'contacted', 'confirmed', 'completed', 'cancelled']).optional(),
  adminNotes: z.string().trim().max(2000).optional(),
});

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const generateInquiryCode = (): string => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `GT-${yyyy}${mm}${dd}-${suffix}`;
};

export const createPublicInquiry = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createPublicInquirySchema>;

    let packageTitle: string | null = null;
    if (payload.packageId) {
      const pkg = await TourPackage.findOne({
        _id: payload.packageId,
        deletedAt: null,
      })
        .select('title')
        .lean();

      if (!pkg) {
        return sendError(res, 'Selected tour package not found', 404);
      }
      packageTitle = pkg.title;
    }

    if (payload.scheduleId) {
      const scheduleExists = await TourSchedule.exists({
        _id: payload.scheduleId,
        deletedAt: null,
      });
      if (!scheduleExists) {
        return sendError(res, 'Selected tour schedule not found', 404);
      }
    }

    let inquiryCode = generateInquiryCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const exists = await BookingInquiry.exists({ inquiryCode });
      if (!exists) break;
      inquiryCode = generateInquiryCode();
    }

    const inquiry = await BookingInquiry.create({
      inquiryCode,
      type: payload.type,
      packageId: payload.packageId ?? null,
      scheduleId: payload.scheduleId ?? null,
      customerName: payload.customerName,
      customerEmail: payload.customerEmail.toLowerCase(),
      customerPhone: payload.customerPhone,
      preferredDate: payload.preferredDate ?? null,
      paxCount: payload.paxCount,
      message: payload.message,
      status: 'new',
    });

    // Non-blocking email notification to admin
    const notifyTarget = process.env.INQUIRY_NOTIFY_EMAIL?.trim();
    if (notifyTarget) {
      void sendMail({
        to: notifyTarget,
        replyTo: inquiry.customerEmail,
        subject: `[Growth Tour] Inquiry Baru ${inquiry.inquiryCode} - ${inquiry.customerName}`,
        html: `
          <h2>Inquiry Baru Masuk (${escapeHtml(inquiry.inquiryCode)})</h2>
          <p><strong>Tipe:</strong> ${escapeHtml(inquiry.type)}</p>
          ${packageTitle ? `<p><strong>Paket:</strong> ${escapeHtml(packageTitle)}</p>` : ''}
          <p><strong>Nama:</strong> ${escapeHtml(inquiry.customerName)}</p>
          <p><strong>Email:</strong> ${escapeHtml(inquiry.customerEmail)}</p>
          <p><strong>Telepon/WA:</strong> ${escapeHtml(inquiry.customerPhone)}</p>
          <p><strong>Jumlah Peserta:</strong> ${inquiry.paxCount} pax</p>
          <p><strong>Pesan:</strong><br/>${escapeHtml(inquiry.message || '-')}</p>
        `,
      }).catch((err) => {
        logger.warn({ err, inquiryCode: inquiry.inquiryCode }, 'Inquiry email notification failed');
      });
    } else {
      logger.warn(
        { inquiryCode: inquiry.inquiryCode },
        'Inquiry email notification skipped: INQUIRY_NOTIFY_EMAIL not configured'
      );
    }

    return sendSuccess(res, inquiry, 'Inquiry submitted successfully', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminListInquiries = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    if (
      req.query.status === 'new' ||
      req.query.status === 'contacted' ||
      req.query.status === 'confirmed' ||
      req.query.status === 'completed' ||
      req.query.status === 'cancelled'
    ) {
      filter.status = req.query.status;
    }

    if (req.query.type === 'booking_request' || req.query.type === 'general_inquiry') {
      filter.type = req.query.type;
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [
        { inquiryCode: regex },
        { customerName: regex },
        { customerEmail: regex },
        { customerPhone: regex },
      ];
    }

    const [items, total] = await Promise.all([
      BookingInquiry.find(filter)
        .populate('packageId', 'title slug destination')
        .populate('scheduleId', 'departureDate returnDate status')
        .populate('handledBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      BookingInquiry.countDocuments(filter),
    ]);

    return sendPagination(res, items, { total, page, limit }, 'Inquiries fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminUpdateInquiry = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid inquiry ID', 400);
    }

    const payload = req.body as z.infer<typeof updateInquirySchema>;
    const inquiry = await BookingInquiry.findById(id);
    if (!inquiry) {
      return sendError(res, 'Inquiry not found', 404);
    }

    if (payload.status !== undefined) {
      inquiry.status = payload.status;
    }
    if (payload.adminNotes !== undefined) {
      inquiry.adminNotes = payload.adminNotes;
    }
    if (req.user?.id) {
      inquiry.handledBy = new mongoose.Types.ObjectId(req.user.id);
    }

    await inquiry.save();

    const populated = await BookingInquiry.findById(inquiry._id)
      .populate('packageId', 'title slug destination')
      .populate('scheduleId', 'departureDate returnDate status')
      .populate('handledBy', 'name email')
      .lean();

    return sendSuccess(res, populated, 'Inquiry updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeleteInquiry = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid inquiry ID', 400);
    }

    const deleted = await BookingInquiry.findByIdAndDelete(id);
    if (!deleted) {
      return sendError(res, 'Inquiry not found', 404);
    }

    return sendSuccess(res, { id }, 'Inquiry deleted');
  } catch (err) {
    return next(err);
  }
};
