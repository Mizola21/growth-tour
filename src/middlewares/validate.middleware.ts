import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';
import { sendError } from '../utils/response';

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export const validate = (schemas: ValidationSchemas) => {
  return (req: Request, res: Response, next: NextFunction): Response | void => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params) as Request['params'];
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query) as Request['query'];
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      return next();
    } catch (err) {
      if (err instanceof ZodError) {
        const formattedErrors = err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }));
        return sendError(res, 'Validation failed', 400, formattedErrors);
      }
      return next(err);
    }
  };
};

export default validate;
