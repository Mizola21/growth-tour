import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { sendError } from '../utils/response';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const GENERIC_MIMES = new Set(['', 'application/octet-stream']);
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export class InvalidMediaTypeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMediaTypeError';
  }
}

const isAllowedImageFile = (file: Express.Multer.File): boolean => {
  const mime = (file.mimetype || '').toLowerCase().trim();
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (ALLOWED_IMAGE_MIMES.has(mime)) {
    return true;
  }

  // Some OS/browsers (especially Windows) send empty or octet-stream MIME for .webp files
  if (GENERIC_MIMES.has(mime) && ALLOWED_IMAGE_EXTS.has(ext)) {
    return true;
  }

  return false;
};

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 10,
  },
  fileFilter: (_req, file, callback) => {
    if (!isAllowedImageFile(file)) {
      callback(
        new InvalidMediaTypeError(
          'Format gambar tidak didukung. Hanya file JPEG, PNG, dan WebP (maks. 5MB) yang diperbolehkan.'
        )
      );
      return;
    }
    callback(null, true);
  },
});

const wrapMulter = (
  middleware: (req: Request, res: Response, next: NextFunction) => void
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    middleware(req, res, (err: unknown) => {
      if (!err) {
        next();
        return;
      }

      if (err instanceof MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          sendError(res, 'Ukuran file melebihi batas maksimal 5MB.', 400);
          return;
        }
        sendError(res, `Upload error: ${err.message}`, 400);
        return;
      }

      if (err instanceof InvalidMediaTypeError) {
        sendError(res, err.message, 400);
        return;
      }

      next(err);
    });
  };
};

export const uploadSingleImage = (fieldName = 'file') =>
  wrapMulter(imageUpload.single(fieldName));

export const uploadMultipleImages = (fieldName = 'files', maxCount = 10) =>
  wrapMulter(imageUpload.array(fieldName, maxCount));

// Supports both single (`file`) and multiple (`files`) field uploads in one endpoint
export const uploadFlexibleImages = wrapMulter(
  imageUpload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'files', maxCount: 10 },
  ])
);
