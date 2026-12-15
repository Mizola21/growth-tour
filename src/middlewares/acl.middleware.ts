import type { NextFunction, Request, Response } from 'express';
import type { RbacAction, RbacModule } from '../models/role.model';
import { sendError } from '../utils/response';

export const authorize = (module: RbacModule, action: RbacAction) => {
  return (req: Request, res: Response, next: NextFunction): Response | void => {
    const role = req.user?.role;

    if (!role) {
      return sendError(res, 'Forbidden: Role not found on authenticated user', 403);
    }

    if (role.slug === 'super_admin') {
      return next();
    }

    const hasPermission = role.permissions?.[module]?.[action] === true;
    if (!hasPermission) {
      return sendError(
        res,
        `Forbidden: Missing "${action}" permission on module "${module}"`,
        403
      );
    }

    return next();
  };
};

export default authorize;
