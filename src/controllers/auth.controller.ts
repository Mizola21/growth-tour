import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { User } from '../models/user.model';
import type { IRole } from '../models/role.model';
import { signAccessToken } from '../utils/jwt';
import { logger } from '../utils/logger';
import { sendError, sendSuccess } from '../utils/response';
import { deleteObjectFromR2 } from '../utils/uploader';

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  avatar: z
    .object({
      url: z.string().url().nullable(),
      key: z.string().nullable(),
    })
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(100),
});

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+password')
      .populate<{ roleId: IRole }>('roleId');

    if (!user) {
      return sendError(res, 'Invalid email or password', 401);
    }

    if (!user.isActive) {
      return sendError(res, 'Account is inactive. Please contact administrator.', 403);
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return sendError(res, 'Invalid email or password', 401);
    }

    const role = user.roleId;
    if (!role || typeof role !== 'object' || !('slug' in role)) {
      return sendError(res, 'User role configuration is invalid', 403);
    }

    const token = signAccessToken({
      sub: user._id.toString(),
      email: user.email,
      roleSlug: role.slug,
    });

    return sendSuccess(
      res,
      {
        token,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          phone: user.phone,
          avatar: user.avatar,
          isActive: user.isActive,
          role: {
            id: role._id.toString(),
            name: role.name,
            slug: role.slug,
            permissions: role.permissions,
          },
        },
      },
      'Login successful'
    );
  } catch (err) {
    return next(err);
  }
};

export const me = async (req: Request, res: Response): Promise<Response> => {
  const user = req.user!;
  return sendSuccess(
    res,
    {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      isActive: user.isActive,
      role: {
        id: user.role._id.toString(),
        name: user.role.name,
        slug: user.role.slug,
        permissions: user.role.permissions,
      },
    },
    'Authenticated user fetched'
  );
};

export const updateProfile = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof updateProfileSchema>;
    const user = await User.findById(req.user!.id).populate<{ roleId: IRole }>('roleId');

    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    const previousAvatarKey = user.avatar?.key ?? null;

    if (payload.name !== undefined) user.name = payload.name;
    if (payload.phone !== undefined) user.phone = payload.phone;
    if (payload.avatar !== undefined) {
      user.avatar = {
        url: payload.avatar.url,
        key: payload.avatar.key,
      };
    }

    await user.save();

    if (
      payload.avatar !== undefined &&
      previousAvatarKey &&
      previousAvatarKey !== payload.avatar.key
    ) {
      void deleteObjectFromR2(previousAvatarKey).catch((err) => {
        logger.warn({ err, key: previousAvatarKey }, 'Failed to cleanup old avatar from R2');
      });
    }

    const role = user.roleId;
    return sendSuccess(
      res,
      {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        avatar: user.avatar,
        isActive: user.isActive,
        role: {
          id: role._id.toString(),
          name: role.name,
          slug: role.slug,
          permissions: role.permissions,
        },
      },
      'Profile updated'
    );
  } catch (err) {
    return next(err);
  }
};

export const changePassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { currentPassword, newPassword } = req.body as z.infer<
      typeof changePasswordSchema
    >;

    const user = await User.findById(req.user!.id)
      .select('+password')
      .populate<{ roleId: IRole }>('roleId');

    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return sendError(res, 'Current password is incorrect', 400);
    }

    user.password = newPassword;
    await user.save();

    const token = signAccessToken({
      sub: user._id.toString(),
      email: user.email,
      roleSlug: user.roleId.slug,
    });

    return sendSuccess(res, { token }, 'Password changed successfully');
  } catch (err) {
    return next(err);
  }
};
