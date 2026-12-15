import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { sendError, sendSuccess } from '../utils/response';
import { deleteObjectFromR2, uploadImageWebpToR2 } from '../utils/uploader';

export const deleteMediaSchema = z.object({
  key: z.string().trim().min(1, 'Media key is required'),
});

const extractUploadedFiles = (req: Request): Express.Multer.File[] => {
  if (req.file) {
    return [req.file];
  }

  if (Array.isArray(req.files)) {
    return req.files;
  }

  if (req.files && typeof req.files === 'object') {
    const map = req.files as Record<string, Express.Multer.File[]>;
    return [...(map.file ?? []), ...(map.files ?? [])];
  }

  return [];
};

export const uploadMedia = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const files = extractUploadedFiles(req);
    if (files.length === 0) {
      return sendError(res, 'No image files uploaded. Use field "file" or "files".', 400);
    }

    const folder =
      typeof req.body?.folder === 'string' && req.body.folder.trim()
        ? req.body.folder.trim()
        : 'media';

    const maxWidth = req.body?.maxWidth ? Number(req.body.maxWidth) : undefined;
    const quality = req.body?.quality ? Number(req.body.quality) : undefined;

    const uploaded = await Promise.all(
      files.map((file) =>
        uploadImageWebpToR2(file.buffer, folder, {
          ...(maxWidth && Number.isFinite(maxWidth) ? { maxWidth } : {}),
          ...(quality && Number.isFinite(quality) ? { quality } : {}),
        })
      )
    );

    return sendSuccess(
      res,
      {
        file: uploaded[0],
        files: uploaded,
        count: uploaded.length,
      },
      'Media uploaded successfully',
      201
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '';
    if (/unsupported image format|corrupt|bad seek|premature end/i.test(message)) {
      return sendError(
        res,
        'File gambar tidak valid atau rusak. Pastikan format JPEG, PNG, atau WebP valid.',
        400
      );
    }
    return next(err);
  }
};

export const deleteMedia = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const keyFromBody = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    const keyFromQuery = typeof req.query?.key === 'string' ? req.query.key.trim() : '';
    const key = keyFromBody || keyFromQuery;

    if (!key) {
      return sendError(res, 'Media key is required', 400);
    }

    await deleteObjectFromR2(key);
    return sendSuccess(res, { key }, 'Media deleted successfully');
  } catch (err) {
    return next(err);
  }
};
