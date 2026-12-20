import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';

const app = createApp();

describe('Health Architecture Probes (/healthz, /healthz/live, /healthz/ready)', () => {
  it('HEALTH-001: GET /healthz/live should return 200 OK with process liveness status', async () => {
    const res = await request(app).get('/healthz/live');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('alive');
    expect(typeof res.body.uptimeSeconds).toBe('number');
    expect(res.body.timestamp).toBeDefined();
  });

  it('HEALTH-002: GET /healthz/ready should return dependency checks without exposing secrets', async () => {
    const res = await request(app).get('/healthz/ready');

    expect([200, 503]).toContain(res.status);
    expect(res.body.checks).toBeDefined();
    expect(res.body.checks.database).toBeDefined();
    expect(res.body.checks.redis).toBeDefined();
    expect(res.body.timestamp).toBeDefined();
    // Verify no credentials leaked
    expect(JSON.stringify(res.body)).not.toMatch(/password|secret|token|key/i);
  });

  it('HEALTH-003: GET /healthz (legacy) should return 200 OK with database connectivity status', async () => {
    const res = await request(app).get('/healthz');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.database).toBe('connected');
  });
});
