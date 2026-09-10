import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { apiRouter } from './routes.js';
import { requestLogger } from './middlewares/request-logger.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { ENV } from './config/env.js';
import path from 'path';
import prisma from './config/prisma.js';

export function createApp() {
  const app = express();

  // Basic Security & Parsing Middlewares
  app.use(
    helmet({
      contentSecurityPolicy: false, // Disabled in dev for Vite proxying
    })
  );

  app.use(
    cors({
      origin: [ENV.CLIENT_ORIGIN, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    })
  );

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));
  app.use(cookieParser());
  app.use(requestLogger);

  // Health check endpoint
  app.get('/healthz', async (req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        database: 'connected',
        uptimeSeconds: Math.floor(process.uptime()),
      });
    } catch (e: any) {
      return res.status(503).json({
        status: 'unhealthy',
        database: 'disconnected',
        error: e.message,
      });
    }
  });

  // Mount API v1 Routes
  app.use('/api/v1', apiRouter);

  // Serve static uploads folder if needed
  app.use('/uploads', express.static(path.resolve(ENV.STORAGE_LOCAL_DIR)));

  // Error Handling Middleware
  app.use(errorHandler);

  return app;
}
