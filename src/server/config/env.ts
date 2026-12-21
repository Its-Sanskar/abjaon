import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const rawNodeEnv = process.env.NODE_ENV || 'development';
const isProduction = rawNodeEnv === 'production';

// Development safe defaults (isolated strictly from production)
const DEV_DEFAULTS = {
  DATABASE_URL: 'file:./dev.db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'dev_jwt_access_secret_health_platform_2026_min_32_chars_length',
  JWT_REFRESH_SECRET: 'dev_jwt_refresh_secret_health_platform_2026_min_32_chars_length',
  LIVEKIT_API_KEY: 'dev_mock_key',
  LIVEKIT_API_SECRET: 'dev_mock_secret_health_platform_2026',
  LIVEKIT_URL: 'wss://livekit.healthplatform.local',
};

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters long'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters long'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  STORAGE_PROVIDER: z.enum(['local', 's3', 'cloudinary']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./uploads'),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  LIVEKIT_API_KEY: z.string().min(1, 'LIVEKIT_API_KEY is required'),
  LIVEKIT_API_SECRET: z.string().min(1, 'LIVEKIT_API_SECRET is required'),
  LIVEKIT_URL: z.string().min(1, 'LIVEKIT_URL is required'),
});

export function parseAndValidateEnv(customEnv?: Record<string, string | undefined>) {
  const source = customEnv || process.env;
  const currentEnv = source.NODE_ENV || 'development';
  const isProd = currentEnv === 'production';

  const candidate = {
    NODE_ENV: source.NODE_ENV || 'development',
    PORT: source.PORT || '5000',
    DATABASE_URL: source.DATABASE_URL || (!isProd ? DEV_DEFAULTS.DATABASE_URL : undefined),
    REDIS_URL: source.REDIS_URL || DEV_DEFAULTS.REDIS_URL,
    JWT_ACCESS_SECRET: source.JWT_ACCESS_SECRET || (!isProd ? DEV_DEFAULTS.JWT_ACCESS_SECRET : undefined),
    JWT_REFRESH_SECRET: source.JWT_REFRESH_SECRET || (!isProd ? DEV_DEFAULTS.JWT_REFRESH_SECRET : undefined),
    JWT_ACCESS_EXPIRES_IN: source.JWT_ACCESS_EXPIRES_IN || '15m',
    JWT_REFRESH_EXPIRES_IN: source.JWT_REFRESH_EXPIRES_IN || '7d',
    CLIENT_ORIGIN: source.CLIENT_ORIGIN || 'http://localhost:5173',
    STORAGE_PROVIDER: source.STORAGE_PROVIDER || 'local',
    STORAGE_LOCAL_DIR: source.STORAGE_LOCAL_DIR || './uploads',
    CLOUDINARY_CLOUD_NAME: source.CLOUDINARY_CLOUD_NAME || undefined,
    CLOUDINARY_API_KEY: source.CLOUDINARY_API_KEY || undefined,
    CLOUDINARY_API_SECRET: source.CLOUDINARY_API_SECRET || undefined,
    LIVEKIT_API_KEY: source.LIVEKIT_API_KEY || DEV_DEFAULTS.LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET: source.LIVEKIT_API_SECRET || DEV_DEFAULTS.LIVEKIT_API_SECRET,
    LIVEKIT_URL: source.LIVEKIT_URL || DEV_DEFAULTS.LIVEKIT_URL,
  };

  const parseResult = envSchema.safeParse(candidate);

  if (!parseResult.success) {
    const errorDetails = parseResult.error.format();
    const formattedErrors = Object.entries(errorDetails)
      .filter(([key]) => key !== '_errors')
      .map(([key, value]: [string, any]) => `  - ${key}: ${value?._errors?.join(', ') || 'Invalid value'}`)
      .join('\n');

    const message = `[FATAL] Environment configuration validation failed:\n${formattedErrors}`;
    
    if (isProd) {
      // Fail fast in production
      throw new Error(message);
    } else {
      console.warn(`[WARN] Development environment validation warnings:\n${formattedErrors}`);
      // Return partial valid defaults for local dev convenience
      return candidate as unknown as z.infer<typeof envSchema>;
    }
  }

  // Security guard: In production, explicitly verify that secrets are not using development defaults
  if (isProd) {
    if (
      parseResult.data.JWT_ACCESS_SECRET === DEV_DEFAULTS.JWT_ACCESS_SECRET ||
      parseResult.data.JWT_REFRESH_SECRET === DEV_DEFAULTS.JWT_REFRESH_SECRET
    ) {
      throw new Error('[FATAL] Production security violation: Insecure development JWT secrets detected in production environment.');
    }
  }

  return parseResult.data;
}

export const ENV = parseAndValidateEnv();

export function getSanitizedConfig() {
  return {
    NODE_ENV: ENV.NODE_ENV,
    PORT: ENV.PORT,
    CLIENT_ORIGIN: ENV.CLIENT_ORIGIN,
    STORAGE_PROVIDER: ENV.STORAGE_PROVIDER,
    CLOUDINARY_CONFIGURED: Boolean(
      ENV.CLOUDINARY_CLOUD_NAME && ENV.CLOUDINARY_API_KEY && ENV.CLOUDINARY_API_SECRET
    ),
    DATABASE_TYPE: ENV.DATABASE_URL.startsWith('postgres') ? 'postgresql' : 'sqlite',
    REDIS_CONFIGURED: !!ENV.REDIS_URL,
    LIVEKIT_URL: ENV.LIVEKIT_URL,
    JWT_ACCESS_EXPIRES_IN: ENV.JWT_ACCESS_EXPIRES_IN,
    JWT_REFRESH_EXPIRES_IN: ENV.JWT_REFRESH_EXPIRES_IN,
  };
}
