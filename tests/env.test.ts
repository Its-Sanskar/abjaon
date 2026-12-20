import { describe, it, expect } from 'vitest';
import { parseAndValidateEnv, getSanitizedConfig } from '../src/server/config/env';

describe('Runtime Environment Security & Configuration Validation', () => {
  it('ENV-001: Should allow development mode with safe dev defaults', () => {
    const config = parseAndValidateEnv({
      NODE_ENV: 'development',
    });

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(5000);
    expect(config.JWT_ACCESS_SECRET).toBeDefined();
    expect(config.DATABASE_URL).toBeDefined();
  });

  it('ENV-002: Should fail fast in production when required DATABASE_URL is missing', () => {
    expect(() => {
      parseAndValidateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: '',
        JWT_ACCESS_SECRET: 'production_super_secure_secret_key_32_characters_minimum',
        JWT_REFRESH_SECRET: 'production_super_secure_refresh_key_32_characters_min',
        LIVEKIT_API_KEY: 'prod_key',
        LIVEKIT_API_SECRET: 'prod_secret',
        LIVEKIT_URL: 'wss://live.prod.health.local',
      });
    }).toThrow(/Environment configuration validation failed/);
  });

  it('ENV-003: Should reject insecure dev fallback secrets in production mode', () => {
    expect(() => {
      parseAndValidateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:pass@localhost:5432/db',
        JWT_ACCESS_SECRET: 'dev_jwt_access_secret_health_platform_2026_min_32_chars_length', // Dev fallback
        JWT_REFRESH_SECRET: 'production_super_secure_refresh_key_32_characters_min',
        LIVEKIT_API_KEY: 'prod_key',
        LIVEKIT_API_SECRET: 'prod_secret',
        LIVEKIT_URL: 'wss://live.prod.health.local',
      });
    }).toThrow(/Production security violation/);
  });

  it('ENV-004: getSanitizedConfig should never expose secret values', () => {
    const sanitized = getSanitizedConfig();
    const serialized = JSON.stringify(sanitized);

    expect(serialized).not.toMatch(/secret|key|password|token/i);
    expect(sanitized.NODE_ENV).toBeDefined();
    expect(sanitized.PORT).toBeDefined();
  });
});
