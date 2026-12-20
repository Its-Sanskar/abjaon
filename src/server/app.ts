import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import { apiRouter } from './routes.js';
import { requestLogger } from './middlewares/request-logger.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { ENV } from './config/env.js';
import path from 'path';
import prisma from './config/prisma.js';
import { checkRedisHealth } from './config/redis.js';

export function createApp() {
  const app = express();

  // Trust reverse proxy headers (Render / Railway / Cloudflare HTTPS termination)
  app.set('trust proxy', 1);

  // Security & Parsing Middlewares
  app.use(
    helmet({
      contentSecurityPolicy: false, // Dev/proxy friendly
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: { action: 'deny' },
      hsts: ENV.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
      noSniff: true,
      xssFilter: true,
    })
  );

  const allowedOrigins = ENV.CLIENT_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          allowedOrigins.includes(origin) ||
          origin === 'http://localhost:5173' ||
          origin === 'http://127.0.0.1:5173' ||
          origin.endsWith('.onrender.com') ||
          origin.endsWith('.up.railway.app') ||
          origin.endsWith('.trycloudflare.com') ||
          origin.endsWith('.pages.dev')
        ) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    })
  );

  app.use(
    express.json({
      limit: '15mb',
      type: ['application/json', 'application/webhook+json'],
      verify: (req: any, _res, buf) => {
        if (req.originalUrl?.includes('/consultations/webhook')) {
          req.rawBody = buf.toString('utf8');
        }
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));
  app.use(cookieParser());
  app.use(requestLogger);

  // Liveness probe: checks if process is alive
  app.get('/healthz/live', (req, res) => {
    return res.status(200).json({
      status: 'alive',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness probe: checks if backing dependencies (PostgreSQL & Redis) are ready
  app.get('/healthz/ready', async (req, res) => {
    let dbStatus = 'down';
    let redisStatus = 'down';

    try {
      await prisma.$queryRaw`SELECT 1`;
      dbStatus = 'up';
    } catch (e: any) {
      dbStatus = 'down';
    }

    try {
      const redisHealth = await checkRedisHealth();
      redisStatus = redisHealth.status;
    } catch {
      redisStatus = 'down';
    }

    // Both must be up for full readiness in production; in local dev allow database to govern readiness
    const isReady = ENV.NODE_ENV === 'production' 
      ? dbStatus === 'up' && redisStatus === 'up' 
      : dbStatus === 'up';

    const statusCode = isReady ? 200 : 503;

    return res.status(statusCode).json({
      status: isReady ? 'ready' : 'not_ready',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      checks: {
        database: dbStatus,
        redis: redisStatus,
      },
    });
  });

  // Legacy Health check endpoint (for backwards compatibility)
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
      });
    }
  });

  // Mount API v1 Routes
  app.use('/api/v1', apiRouter);

  // Serve static uploads folder if needed
  app.use('/uploads', express.static(path.resolve(ENV.STORAGE_LOCAL_DIR)));

  // Serve built React SPA assets in production (single-service deployment)
  const clientDistDir = path.resolve('dist');
  const clientIndexPath = path.join(clientDistDir, 'index.html');
  if (fs.existsSync(clientIndexPath)) {
    app.use(
      express.static(clientDistDir, {
        index: false,
      })
    );

    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api') ||
        req.path.startsWith('/socket.io') ||
        req.path.startsWith('/uploads') ||
        req.path.startsWith('/healthz')
      ) {
        return next();
      }
      return res.sendFile(clientIndexPath);
    });
  }

  // Error Handling Middleware
  app.use(errorHandler);

  return app;
}
