import 'dotenv/config';
import http from 'http';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import pinoHttp from 'pino-http';
import apiRouter from './routes/api';
import { connectDatabase, disconnectDatabase } from './utils/database';
import { logger } from './utils/logger';
import { sendError } from './utils/response';
import { initSocketServer } from './utils/socket';
import { LOCAL_UPLOADS_DIR } from './utils/uploader';

const PORT = Number(process.env.PORT) || 5000;
const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser clients (curl/health checks) and configured frontend origins
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`CORS policy: origin ${origin} is not allowed`));
  },
  credentials: true,
};

export const app = express();
app.set('trust proxy', 1);

// HTTP request logging
app.use(pinoHttp({ logger }));

// Security middlewares
app.use(helmet());
app.use(cors(corsOptions));
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests, please try again later.',
    },
  })
);

// Body parsers
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Input sanitization & parameter pollution protection
app.use(mongoSanitize());
app.use(hpp());

// Serve locally stored media uploads (fallback when R2 is not configured)
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  },
  express.static(LOCAL_UPLOADS_DIR, {
    maxAge: '30d',
    immutable: true,
  })
);

// API routes
app.use('/api', apiRouter);

// 404 handler
app.use((_req: Request, res: Response) => {
  return sendError(res, 'Route not found', 404);
});

// Centralized error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error({ err }, 'Unhandled application error');
  const statusCode = err.message.startsWith('CORS policy:') ? 403 : 500;
  return sendError(
    res,
    process.env.NODE_ENV === 'production' && statusCode === 500
      ? 'Internal server error'
      : err.message,
    statusCode
  );
});

// HTTP Server + Real-Time Socket.io Live Chat Engine
export const httpServer = http.createServer(app);
export const io = initSocketServer(httpServer, ALLOWED_ORIGINS);

const startServer = async (): Promise<void> => {
  try {
    if (process.env.MONGODB_URI) {
      await connectDatabase();
    } else {
      logger.warn('MONGODB_URI is not set; starting server without database connection');
    }

    httpServer.listen(PORT, () => {
      logger.info({ port: PORT, env: process.env.NODE_ENV || 'development' }, 'Growth Tour backend started');
    });
  } catch (err) {
    logger.fatal({ err }, 'Server failed to start');
    process.exit(1);
  }
};

const shutdown = async (signal: string): Promise<void> => {
  logger.info({ signal }, 'Shutting down gracefully');
  io.close();
  httpServer.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

if (require.main === module) {
  void startServer();
}
