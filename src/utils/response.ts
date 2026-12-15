import type { Response } from 'express';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const sendSuccess = <T>(
  res: Response,
  data: T,
  message = 'Success',
  statusCode = 200
): Response => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

export const sendError = (
  res: Response,
  message = 'Internal server error',
  statusCode = 500,
  errors?: unknown
): Response => {
  return res.status(statusCode).json({
    success: false,
    message,
    ...(errors !== undefined ? { errors } : {}),
  });
};

export const sendPagination = <T>(
  res: Response,
  data: T[],
  pagination: { total: number; page: number; limit: number },
  message = 'Success',
  statusCode = 200
): Response => {
  const safeLimit = Math.max(1, pagination.limit);
  const safePage = Math.max(1, pagination.page);
  const meta: PaginationMeta = {
    total: pagination.total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.ceil(pagination.total / safeLimit),
  };

  return res.status(statusCode).json({
    success: true,
    message,
    data,
    pagination: meta,
  });
};

export default {
  success: sendSuccess,
  error: sendError,
  pagination: sendPagination,
};
