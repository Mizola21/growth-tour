import mongoose, { Schema, type Document } from 'mongoose';

export const RBAC_MODULES = [
  'users',
  'roles',
  'tourPackages',
  'tourSchedules',
  'inquiries',
  'cms',
  'chats',
  'settings',
] as const;

export type RbacModule = (typeof RBAC_MODULES)[number];
export type RbacAction = 'read' | 'create' | 'update' | 'delete';

export interface PermissionActions {
  read: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
}

export type RolePermissions = Record<RbacModule, PermissionActions>;

export interface IRole extends Document {
  name: string;
  slug: string;
  description?: string;
  isSystemRole: boolean;
  permissions: RolePermissions;
  createdAt: Date;
  updatedAt: Date;
}

const permissionActionSchema = {
  read: { type: Boolean, default: false },
  create: { type: Boolean, default: false },
  update: { type: Boolean, default: false },
  delete: { type: Boolean, default: false },
};

const roleSchema = new Schema<IRole>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true, index: true },
    description: { type: String, default: '' },
    isSystemRole: { type: Boolean, default: false },
    permissions: {
      users: permissionActionSchema,
      roles: permissionActionSchema,
      tourPackages: permissionActionSchema,
      tourSchedules: permissionActionSchema,
      inquiries: permissionActionSchema,
      cms: permissionActionSchema,
      chats: permissionActionSchema,
      settings: permissionActionSchema,
    },
  },
  { timestamps: true }
);

export const Role = mongoose.model<IRole>('Role', roleSchema);
export default Role;
