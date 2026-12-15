import type { NextFunction, Request, Response } from 'express';
import { User } from '../models/user.model';
import type { IRole } from '../models/role.model';
import { verifyAccessToken } from '../utils/jwt';
import { sendError } from '../utils/response';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar: {
    url: string | null;
    key: string | null;
  };
  isActive: boolean;
  role: IRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return sendError(res, 'Unauthorized: Missing or malformed Bearer token', 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return sendError(res, 'Unauthorized: Token is empty', 401);
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      return sendError(res, 'Unauthorized: Invalid or expired token', 401);
    }

    const user = await User.findById(decoded.sub).populate<{ roleId: IRole }>('roleId');
    if (!user) {
      return sendError(res, 'Unauthorized: User no longer exists', 401);
    }

    if (!user.isActive) {
      return sendError(res, 'Forbidden: User account is inactive', 403);
    }

    if (user.passwordChangedAt && decoded.iat) {
      const tokenIssuedAtMs = decoded.iat * 1000;
      if (tokenIssuedAtMs < user.passwordChangedAt.getTime()) {
        return sendError(
          res,
          'Unauthorized: Password was recently changed, please log in again',
          401
        );
      }
    }

    if (!user.roleId || typeof user.roleId !== 'object' || !('slug' in user.roleId)) {
      return sendError(res, 'Forbidden: User role is not configured', 403);
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      isActive: user.isActive,
      role: user.roleId,
    };

    return next();
  } catch (err) {
    return next(err);
  }
};

export default authenticate;
