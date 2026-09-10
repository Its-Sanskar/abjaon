import http from 'http';
import { createApp } from './app.js';
import { setupWebSocket } from './websocket.js';
import { ENV } from './config/env.js';
import logger from './utils/logger.js';
import prisma from './config/prisma.js';

const app = createApp();
const server = http.createServer(app);
const io = setupWebSocket(server);

// Attach io to app for access in controllers if needed
app.set('io', io);

server.listen(ENV.PORT, () => {
  logger.info(`🚀 Health & Clinic Network Platform Server running on port ${ENV.PORT} [${ENV.NODE_ENV}]`);
  logger.info(`👉 Health Probe: http://localhost:${ENV.PORT}/healthz`);
  logger.info(`👉 API Base: http://localhost:${ENV.PORT}/api/v1`);
});

// Graceful Shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  server.close(async () => {
    await prisma.$disconnect();
    logger.info('HTTP server and Database connections closed');
    process.exit(0);
  });
});
