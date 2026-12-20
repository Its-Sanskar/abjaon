import { Redis } from 'ioredis';
import { logger } from '../utils/logger.js';
import { ENV } from './env.js';

let redisInstance: Redis | null = null;
let isRedisAvailable = false;

export function getRedisClient(): Redis {
  if (!redisInstance) {
    const redisUrl = ENV.REDIS_URL || 'redis://localhost:6379';

    redisInstance = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy(times) {
        if (times > 3) {
          // Cease aggressive retrying in environments without Redis
          return null;
        }
        return Math.min(times * 200, 1000);
      },
      enableOfflineQueue: false,
    });

    redisInstance.on('connect', () => {
      isRedisAvailable = true;
      logger.info('Connected to Redis');
    });

    redisInstance.on('ready', () => {
      isRedisAvailable = true;
      logger.info('Redis connection ready');
    });

    redisInstance.on('error', (err) => {
      isRedisAvailable = false;
      logger.warn({ error: err.message }, 'Redis connection warning: Redis service is unavailable');
    });

    redisInstance.on('close', () => {
      isRedisAvailable = false;
    });
  }

  return redisInstance;
}

export async function checkRedisHealth(): Promise<{
  isConnected: boolean;
  latencyMs?: number;
  status: string;
  error?: string;
}> {
  const client = getRedisClient();
  const startTime = Date.now();

  try {
    if (client.status === 'wait') {
      await client.connect().catch((err) => {
        // connect error handled by error listener
      });
    }

    const pong = await Promise.race([
      client.ping(),
      new Promise<string>((_, reject) =>
        setTimeout(() => reject(new Error('Redis ping timeout (1500ms)')), 1500)
      ),
    ]);

    const latencyMs = Date.now() - startTime;
    return {
      isConnected: pong === 'PONG',
      latencyMs,
      status: 'up',
    };
  } catch (err: any) {
    return {
      isConnected: false,
      status: 'down',
      error: err.message || 'Redis connection failed',
    };
  }
}

export const redis = getRedisClient();
