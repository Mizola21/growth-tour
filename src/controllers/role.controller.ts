import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Role } from '../models/role.model';
import { User } from '../models/user.model';
import { sendError, sendSuccess } from '../utils/response';

const permissionActionSchema = z
  .object({
    read: z.boolean().default(false),
    create: z.boolean().default(false),
    update: z.boolean().default(false),
    delete: z.boolean().default(false),
  })
  .default({ read: false, create: false, update: false, delete: false });

const permissionsSchema = z
  .object({
    users: permissionActionSchema,
    roles: permissionActionSchema,
    tourPackages: permissionActionSchema,
    tourSchedules: permissionActionSchema,
    inquiries: permissionActionSchema,
    cms: permissionActionSchema,
    chats: permissionActionSchema,
    settings: permissionActionSchema,
  })
  .partial();

export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .lowercase()
    .regex(/^[a-z0-9_-]+$/, 'Slug may only contain lowercase letters, numbers, "-" and "_"')
    .optional(),
  description: z.string().trim().max(300).optional(),
  permissions: permissionsSchema.optional(),
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  slug: z
    .string()
    .trim()
    .lowercase()
    .regex(/^[a-z0-9_-]+$/, 'Slug may only contain lowercase letters, numbers, "-" and "_"')
    .optional(),
  description: z.string().trim().max(300).optional(),
  permissions: permissionsSchema.optional(),
});

const toSlug = (input: string): string =>
  input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export const listRoles = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const roles = await Role.find().sort({ isSystemRole: -1, createdAt: 1 }).lean();
    return sendSuccess(res, roles, 'Roles fetched');
  } catch (err) {
    return next(err);
  }
};

export const getRoleById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid role ID', 400);
    }

    const role = await Role.findById(id).lean();
    if (!role) {
      return sendError(res, 'Role not found', 404);
    }

    return sendSuccess(res, role, 'Role fetched');
  } catch (err) {
    return next(err);
  }
};

export const createRole = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof createRoleSchema>;
    const slug = payload.slug || toSlug(payload.name);

    const existing = await Role.findOne({ $or: [{ slug }, { name: payload.name }] }).lean();
    if (existing) {
      return sendError(res, 'Role with this name or slug already exists', 409);
    }

    const role = await Role.create({
      name: payload.name,
      slug,
      description: payload.description ?? '',
      isSystemRole: false,
      permissions: payload.permissions ?? {},
    });

    return sendSuccess(res, role, 'Role created', 201);
  } catch (err) {
    return next(err);
  }
};

export const updateRole = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid role ID', 400);
    }

    const payload = req.body as z.infer<typeof updateRoleSchema>;
    const role = await Role.findById(id);
    if (!role) {
      return sendError(res, 'Role not found', 404);
    }

    if (role.isSystemRole && payload.slug && payload.slug !== role.slug) {
      return sendError(res, 'Cannot change slug of a system role', 400);
    }

    if (payload.name && payload.name !== role.name) {
      const nameConflict = await Role.exists({ name: payload.name, _id: { $ne: role._id } });
      if (nameConflict) {
        return sendError(res, 'Role name already in use', 409);
      }
      role.name = payload.name;
    }

    if (payload.slug && payload.slug !== role.slug) {
      const slugConflict = await Role.exists({ slug: payload.slug, _id: { $ne: role._id } });
      if (slugConflict) {
        return sendError(res, 'Role slug already in use', 409);
      }
      role.slug = payload.slug;
    }

    if (payload.description !== undefined) {
      role.description = payload.description;
    }

    if (payload.permissions) {
      for (const [mod, actions] of Object.entries(payload.permissions)) {
        if (actions) {
          role.permissions[mod as keyof typeof role.permissions] = actions;
        }
      }
    }

    await role.save();
    return sendSuccess(res, role, 'Role updated');
  } catch (err) {
    return next(err);
  }
};

export const deleteRole = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid role ID', 400);
    }

    const role = await Role.findById(id);
    if (!role) {
      return sendError(res, 'Role not found', 404);
    }

    if (role.isSystemRole) {
      return sendError(res, 'System roles cannot be deleted', 400);
    }

    const assignedUserExists = await User.exists({ roleId: role._id });
    if (assignedUserExists) {
      return sendError(
        res,
        'Cannot delete role while users are still assigned to it',
        400
      );
    }

    await role.deleteOne();
    return sendSuccess(res, { id: role._id.toString() }, 'Role deleted');
  } catch (err) {
    return next(err);
  }
};
