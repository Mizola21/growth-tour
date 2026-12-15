import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { NavigationMenu } from '../models/navigationMenu.model';
import { sendError, sendSuccess } from '../utils/response';

export const createMenuSchema = z.object({
  location: z.enum(['header', 'footer']),
  label: z.string().trim().min(1).max(80),
  url: z.string().trim().min(1).max(500),
  target: z.enum(['_self', '_blank']).optional().default('_self'),
  order: z.coerce.number().int().min(0).optional().default(0),
  parentId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid parentId')
    .nullable()
    .optional()
    .default(null),
  isActive: z.boolean().optional().default(true),
});

export const updateMenuSchema = createMenuSchema.partial();

export const publicListMenus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const filter: Record<string, unknown> = { isActive: true };
    if (req.query.location === 'header' || req.query.location === 'footer') {
      filter.location = req.query.location;
    }

    const menus = await NavigationMenu.find(filter)
      .sort({ location: 1, order: 1, createdAt: 1 })
      .lean();

    return sendSuccess(res, menus, 'Navigation menus fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminListMenus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.location === 'header' || req.query.location === 'footer') {
      filter.location = req.query.location;
    }

    const menus = await NavigationMenu.find(filter)
      .sort({ location: 1, order: 1, createdAt: 1 })
      .lean();

    return sendSuccess(res, menus, 'Navigation menus fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminCreateMenu = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createMenuSchema>;

    if (payload.parentId) {
      const parentExists = await NavigationMenu.exists({ _id: payload.parentId });
      if (!parentExists) {
        return sendError(res, 'Parent menu not found', 404);
      }
    }

    const created = await NavigationMenu.create(payload);
    return sendSuccess(res, created, 'Navigation menu created', 201);
  } catch (err) {
    return next(err);
  }
};

export const adminUpdateMenu = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid menu ID', 400);
    }

    const payload = req.body as z.infer<typeof updateMenuSchema>;
    if (payload.parentId && payload.parentId === id) {
      return sendError(res, 'Menu cannot be its own parent', 400);
    }

    const menu = await NavigationMenu.findById(id);
    if (!menu) {
      return sendError(res, 'Navigation menu not found', 404);
    }

    if (payload.parentId) {
      const parentExists = await NavigationMenu.exists({ _id: payload.parentId });
      if (!parentExists) {
        return sendError(res, 'Parent menu not found', 404);
      }
    }

    Object.assign(menu, payload);
    await menu.save();

    return sendSuccess(res, menu, 'Navigation menu updated');
  } catch (err) {
    return next(err);
  }
};

export const adminDeleteMenu = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid menu ID', 400);
    }

    const deleted = await NavigationMenu.findByIdAndDelete(id);
    if (!deleted) {
      return sendError(res, 'Navigation menu not found', 404);
    }

    await NavigationMenu.updateMany({ parentId: deleted._id }, { $set: { parentId: null } });
    return sendSuccess(res, { id }, 'Navigation menu deleted');
  } catch (err) {
    return next(err);
  }
};
