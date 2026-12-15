import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { logger } from './logger';

interface R2Config {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

export interface OptimizeImageOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  fit?: keyof sharp.FitEnum;
}

export interface UploadResult {
  key: string;
  url: string;
  mimeType: string;
  size: number;
}

export const LOCAL_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const PLACEHOLDER_PREFIX = 'your_';
let cachedClient: S3Client | null = null;
let cachedEndpoint = '';

const isFilledValue = (val: string | undefined): val is string => {
  if (!val) return false;
  const trimmed = val.trim();
  return trimmed.length > 0 && !trimmed.toLowerCase().startsWith(PLACEHOLDER_PREFIX);
};

const normalizeR2Endpoint = (accountIdOrUrl: string): string => {
  const trimmed = accountIdOrUrl.trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}.r2.cloudflarestorage.com`;
};

const getR2Config = (): R2Config | null => {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME;
  const publicUrl = process.env.R2_PUBLIC_URL;

  if (
    !isFilledValue(accountId) ||
    !isFilledValue(accessKeyId) ||
    !isFilledValue(secretAccessKey) ||
    !isFilledValue(bucketName) ||
    !isFilledValue(publicUrl)
  ) {
    return null;
  }

  return {
    endpoint: normalizeR2Endpoint(accountId),
    accessKeyId: accessKeyId.trim(),
    secretAccessKey: secretAccessKey.trim(),
    bucketName: bucketName.trim(),
    publicUrl: publicUrl.trim().replace(/\/+$/, ''),
  };
};

export const getR2Client = (config: R2Config): S3Client => {
  if (!cachedClient || cachedEndpoint !== config.endpoint) {
    cachedEndpoint = config.endpoint;
    cachedClient = new S3Client({
      region: 'auto',
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return cachedClient;
};

const getBackendPublicBaseUrl = (): string => {
  const configured = process.env.BACKEND_PUBLIC_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const port = Number(process.env.PORT) || 5000;
  return `http://localhost:${port}`;
};

const resolveSafeLocalPath = (key: string): string | null => {
  const normalizedKey = key.replace(/^\/+/, '').replace(/\\/g, '/');
  if (!normalizedKey || normalizedKey.includes('..')) {
    return null;
  }
  const fullPath = path.resolve(LOCAL_UPLOADS_DIR, normalizedKey);
  const rootWithSep = LOCAL_UPLOADS_DIR.endsWith(path.sep)
    ? LOCAL_UPLOADS_DIR
    : `${LOCAL_UPLOADS_DIR}${path.sep}`;
  if (!fullPath.startsWith(rootWithSep)) {
    return null;
  }
  return fullPath;
};

const saveBufferLocally = async (
  buffer: Buffer,
  key: string,
  mimeType: string
): Promise<UploadResult> => {
  const targetPath = resolveSafeLocalPath(key);
  if (!targetPath) {
    throw new Error('Invalid upload target path');
  }

  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);

  return {
    key,
    url: `${getBackendPublicBaseUrl()}/uploads/${key}`,
    mimeType,
    size: buffer.length,
  };
};

export const compressImageToWebp = async (
  input: Buffer,
  options: OptimizeImageOptions = {}
): Promise<Buffer> => {
  const { maxWidth = 1600, maxHeight, quality = 82, fit = 'inside' } = options;

  let pipeline = sharp(input).rotate();

  if (maxWidth || maxHeight) {
    pipeline = pipeline.resize({
      width: maxWidth,
      height: maxHeight,
      fit,
      withoutEnlargement: true,
    });
  }

  return pipeline.webp({ quality }).toBuffer();
};

const sanitizeFolder = (folder: string): string => {
  return folder
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.\./g, '')
    .replace(/[^a-zA-Z0-9/_-]/g, '');
};

export const uploadImageWebpToR2 = async (
  input: Buffer,
  folder = 'uploads',
  options: OptimizeImageOptions = {}
): Promise<UploadResult> => {
  const webpBuffer = await compressImageToWebp(input, options);

  const cleanFolder = sanitizeFolder(folder) || 'uploads';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.webp`;
  const key = `${cleanFolder}/${uniqueName}`;

  const config = getR2Config();
  if (!config) {
    logger.info({ key }, 'R2 config not complete; storing WebP image locally in backend/uploads');
    return saveBufferLocally(webpBuffer, key, 'image/webp');
  }

  const client = getR2Client(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: webpBuffer,
      ContentType: 'image/webp',
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  return {
    key,
    url: `${config.publicUrl}/${key}`,
    mimeType: 'image/webp',
    size: webpBuffer.length,
  };
};

export const uploadFileToR2 = async (
  input: Buffer,
  mimeType: string,
  extension: string,
  folder = 'files'
): Promise<UploadResult> => {
  const cleanFolder = sanitizeFolder(folder) || 'files';
  const cleanExt = extension.replace(/^\.+/, '').replace(/[^a-zA-Z0-9]/g, '') || 'bin';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${cleanExt}`;
  const key = `${cleanFolder}/${uniqueName}`;

  const config = getR2Config();
  if (!config) {
    logger.info({ key }, 'R2 config not complete; storing file locally in backend/uploads');
    return saveBufferLocally(input, key, mimeType);
  }

  const client = getR2Client(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: input,
      ContentType: mimeType,
    })
  );

  return {
    key,
    url: `${config.publicUrl}/${key}`,
    mimeType,
    size: input.length,
  };
};

export const deleteObjectFromR2 = async (key: string | null | undefined): Promise<void> => {
  if (!key || !key.trim()) {
    return;
  }

  // Always clean up local fallback file if present
  const localPath = resolveSafeLocalPath(key);
  if (localPath) {
    try {
      await fs.unlink(localPath);
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        throw err;
      }
    }
  }

  const config = getR2Config();
  if (!config) {
    return;
  }

  const client = getR2Client(config);
  await client.send(
    new DeleteObjectCommand({
      Bucket: config.bucketName,
      Key: key,
    })
  );
};

export const safeDeleteFromR2 = (key: string | null | undefined): void => {
  if (!key || !key.trim()) {
    return;
  }
  void deleteObjectFromR2(key).catch((err) => {
    logger.warn({ err, key }, 'Non-fatal media cleanup failed');
  });
};
