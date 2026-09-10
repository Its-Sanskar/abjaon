# Health & Clinic Network Platform — Deployment & Infrastructure Guide

**Document Version:** 1.0.0  
**Target Infrastructure:** Containerized Multi-Tier Topology (Docker / Kubernetes / AWS ECS)  
**Date:** August 2026

---

## 1. Environment Topology

```
                  ┌─────────────────────────────────┐
                  │    Internet / Cloudflare DNS    │
                  └────────────────┬────────────────┘
                                   │ HTTPS :443
                  ┌────────────────▼────────────────┐
                  │      Nginx Reverse Proxy        │ ── SSL Termination & Gzip
                  └────────────────┬────────────────┘
                                   │
                 ┌─────────────────┴─────────────────┐
                 │                                   │
      ┌──────────▼──────────┐             ┌──────────▼──────────┐
      │   Frontend Client   │             │   Backend Node API  │
      │   (Vite SPA / Static│             │   (Port 5000 / PM2) │
      └─────────────────────┘             └──────────┬──────────┘
                                                     │
                                   ┌─────────────────┴─────────────────┐
                                   │                                   │
                        ┌──────────▼──────────┐             ┌──────────▼──────────┐
                        │   PostgreSQL 16     │             │   Redis 7 (Cache)   │
                        │   (Port 5432)       │             │   (Port 6379)       │
                        └─────────────────────┘             └─────────────────────┘
```

---

## 2. Environment Configuration & Variables

Create `.env` in root based on environment:

```ini
# Node Environment
NODE_ENV=production
PORT=5000
API_BASE_URL=https://api.healthnetwork.com

# Database Connection
DATABASE_URL=postgresql://health_admin:SecretDBPass123!@postgres:5432/health_clinic_db?schema=public&connection_limit=20

# Redis Connection
REDIS_URL=redis://:SecretRedisPass123!@redis:6379/0

# Authentication & Cryptography
JWT_ACCESS_SECRET=c2e8a60421e428e938210356bf1a00a12ff31e0c660f78
JWT_REFRESH_SECRET=7f51a2d3e4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Telehealth WebRTC (LiveKit / Daily)
LIVEKIT_API_KEY=devkey_12345
LIVEKIT_API_SECRET=secret_1234567890abcdef
LIVEKIT_URL=wss://livekit.healthnetwork.com

# Object Storage (AWS S3 / MinIO)
STORAGE_PROVIDER=S3
S3_BUCKET_NAME=health-reports-private-prod
S3_REGION=ap-south-1
AWS_ACCESS_KEY_ID=AKIA_EXAMPLE_KEY
AWS_SECRET_ACCESS_KEY=EXAMPLE_SECRET_KEY
S3_SIGNED_URL_EXPIRY_SECONDS=900

# Client App URL (for CORS whitelist)
CLIENT_ORIGIN=https://app.healthnetwork.com
```

---

## 3. Docker Containerization

### 3.1 Backend & Frontend Multi-Stage Dockerfile
```dockerfile
# Stage 1: Build Frontend and Backend
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Production Runner
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci --only=production
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

EXPOSE 5000
CMD ["npm", "run", "start"]
```

### 3.2 Docker Compose (`docker-compose.yml`)
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: health_postgres
    restart: always
    environment:
      POSTGRES_USER: health_admin
      POSTGRES_PASSWORD: SecretDBPass123!
      POSTGRES_DB: health_clinic_db
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  redis:
    image: redis:7-alpine
    container_name: health_redis
    restart: always
    command: redis-server --requirepass SecretRedisPass123!
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"

  app:
    build: .
    container_name: health_app
    restart: always
    depends_on:
      - postgres
      - redis
    env_file: .env
    ports:
      - "5000:5000"

volumes:
  postgres_data:
  redis_data:
```

---

## 4. Database Migrations & Zero-Downtime Deployment

1. **Pre-Deployment:**
   ```bash
   # Run Prisma database migration safely
   npx prisma migrate deploy
   ```
2. **Blue-Green / Rolling Deployment:**
   * Spin up new container instance with updated code.
   * Run HTTP health check probe `/healthz/ready`.
   * Switch traffic on reverse proxy / load balancer.
   * Terminate old container instance gracefully.

---

## 5. Backup & Disaster Recovery Strategy

* **PostgreSQL Automated Backups:**
  * Daily full automated `pg_dump` with gzip compression uploaded to an encrypted off-site S3 bucket with strict 30-day lifecycle retention.
  * Continuous Write-Ahead Log (WAL) archiving for Point-In-Time Recovery (PITR).
* **Recovery Objectives:**
  * **Recovery Point Objective (RPO):** $< 15\text{ minutes}$.
  * **Recovery Time Objective (RTO):** $< 30\text{ minutes}$.
* **Bi-Annual Disaster Recovery Drills:**
  * Automated staging environment restoration tests executing full restore from snapshot.
