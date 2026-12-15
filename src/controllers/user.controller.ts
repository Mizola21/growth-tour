import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Role } from '../models/role.model';
import { User } from '../models/user.model';
import { logger } from '../utils/logger';
import { sendError, sendPagination, sendSuccess } from '../utils/response';
import { deleteObjectFromR2 } from '../utils/uploader';

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  phone: z.string().trim().max(30).optional(),
  roleId: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid roleId'),
  isActive: z.boolean().optional(),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  roleId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid roleId')
    .optional(),
  isActive: z.boolean().optional(),
});

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listUsers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    if (typeof req.query.roleId === 'string' && mongoose.Types.ObjectId.isValid(req.query.roleId)) {
      filter.roleId = req.query.roleId;
    }

    if (req.query.isActive === 'true' || req.query.isActive === 'false') {
      filter.isActive = req.query.isActive === 'true';
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .populate('roleId', 'name slug isSystemRole')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    return sendPagination(res, users, { total, page, limit }, 'Users fetched');
  } catch (err) {
    return next(err);
  }
};

export const getUserById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid user ID', 400);
    }

    const user = await User.findById(id)
      .populate('roleId', 'name slug isSystemRole permissions')
      .lean();
    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    return sendSuccess(res, user, 'User fetched');
  } catch (err) {
    return next(err);
  }
};

export const createUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createUserSchema>;
    const normalizedEmail = payload.email.toLowerCase();

    const [emailExists, roleExists] = await Promise.all([
      User.exists({ email: normalizedEmail }),
      Role.exists({ _id: payload.roleId }),
    ]);

    if (emailExists) {
      return sendError(res, 'Email is already registered', 409);
    }

    if (!roleExists) {
      return sendError(res, 'Target role not found', 404);
    }

    const user = await User.create({
      name: payload.name,
      email: normalizedEmail,
      password: payload.password,
      phone: payload.phone ?? '',
      roleId: payload.roleId,
      isActive: payload.isActive ?? true,
    });

    const populated = await User.findById(user._id)
      .populate('roleId', 'name slug isSystemRole')
      .lean();

    return sendSuccess(res, populated, 'User created', 201);
  } catch (err) {
    return next(err);
  }
};

export const updateUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid user ID', 400);
    }

    const payload = req.body as z.infer<typeof updateUserSchema>;
    const user = await User.findById(id);
    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    if (req.user?.id === id && payload.isActive === false) {
      return sendError(res, 'You cannot deactivate your own account', 400);
    }

    if (payload.email && payload.email.toLowerCase() !== user.email) {
      const normalizedEmail = payload.email.toLowerCase();
      const emailConflict = await User.exists({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });
      if (emailConflict) {
        return sendError(res, 'Email is already registered', 409);
      }
      user.email = normalizedEmail;
    }

    if (payload.roleId) {
      const roleExists = await Role.exists({ _id: payload.roleId });
      if (!roleExists) {
        return sendError(res, 'Target role not found', 404);
      }
      user.roleId = new mongoose.Types.ObjectId(payload.roleId);
    }

    if (payload.name !== undefined) user.name = payload.name;
    if (payload.phone !== undefined) user.phone = payload.phone;
    if (payload.isActive !== undefined) user.isActive = payload.isActive;
    if (payload.password) user.password = payload.password;

    await user.save();

    const updated = await User.findById(user._id)
      .populate('roleId', 'name slug isSystemRole')
      .lean();

    return sendSuccess(res, updated, 'User updated');
  } catch (err) {
    return next(err);
  }
};

export const deleteUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid user ID', 400);
    }

    if (req.user?.id === id) {
      return sendError(res, 'You cannot delete your own account', 400);
    }

    const user = await User.findById(id);
    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    const avatarKey = user.avatar?.key ?? null;
    await user.deleteOne();

    if (avatarKey) {
      void deleteObjectFromR2(avatarKey).catch((err) => {
        logger.warn({ err, key: avatarKey }, 'Failed to cleanup user avatar from R2');
      });
    }

    return sendSuccess(res, { id }, 'User deleted');
  } catch (err) {
    return next(err);
  }
};
