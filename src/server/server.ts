import http from 'http';
import bcrypt from 'bcryptjs';
import { createApp } from './app.js';
import { setupWebSocket } from './websocket.js';
import { ENV } from './config/env.js';
import logger from './utils/logger.js';
import prisma from './config/prisma.js';

/**
 * Ensures an empty fresh cloud database has regional hub cities and a Master Admin account.
 * Safe and idempotent: skips completely if any user already exists.
 */
async function ensureInitialBootstrapData() {
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) return;

    const adminEmail = process.env.ADMIN_EMAIL || 'sanskar@gmail.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin@123';
    const adminPhone = process.env.ADMIN_PHONE || '+919000000099';

    const defaultCities = [
      { name: 'Chhindwara', state: 'Madhya Pradesh', country: 'India' },
      { name: 'Jabalpur', state: 'Madhya Pradesh', country: 'India' },
      { name: 'Bhopal', state: 'Madhya Pradesh', country: 'India' },
    ];

    for (const city of defaultCities) {
      const existingCity = await prisma.city.findFirst({
        where: { name: city.name, state: city.state },
      });
      if (!existingCity) {
        await prisma.city.create({ data: city });
      }
    }

    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.create({
      data: {
        email: adminEmail,
        phone: adminPhone,
        passwordHash,
        role: 'MASTER_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true,
        isPhoneVerified: true,
      },
    });

    logger.info({ adminEmail }, 'Bootstrapped initial Master Admin and default cities');
  } catch (err: any) {
    logger.warn({ error: err?.message }, 'Bootstrap check skipped or failed');
  }
}

const app = createApp();
const server = http.createServer(app);
const io = setupWebSocket(server);

// Attach io to app for access in controllers if needed
app.set('io', io);

server.listen(ENV.PORT, async () => {
  logger.info(`🚀 Health & Clinic Network Platform Server running on port ${ENV.PORT} [${ENV.NODE_ENV}]`);
  logger.info(`👉 Health Probe: http://localhost:${ENV.PORT}/healthz`);
  logger.info(`👉 API Base: http://localhost:${ENV.PORT}/api/v1`);
  await ensureInitialBootstrapData();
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
