import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { createServerDatabase, ServerDbInstance } from '@inventory/database-server';
import { authRoutes } from './routes/auth.routes.js';
import { deviceRoutes } from './routes/devices.routes.js';
import { syncRoutes } from './routes/sync.routes.js';

// Load .env looking both in current directory and monorepo root
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
  path.resolve(process.cwd(), 'apps/api/.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}
dotenv.config(); // fallback default

export async function buildApp(dbInstance?: ServerDbInstance) {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
  });

  const corsOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
    : null;

  await app.register(cors, {
    origin: corsOrigins && corsOrigins.length > 0 ? corsOrigins : true,
    credentials: true,
  });

  const jwtSecret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production' && (!jwtSecret || jwtSecret.length < 32)) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production');
  }

  await app.register(jwt, {
    secret: jwtSecret || 'dev-only-jwt-secret-change-in-production-32chars',
    sign: { expiresIn: '30d' },
  });

  await app.register(rateLimit, {
    max: Number(process.env.RATE_LIMIT_MAX || 500),
    timeWindow: '1 minute',
  });

  app.setErrorHandler((err: any, _req, reply) => {
    app.log.error(err);
    const statusCode = err?.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    const message =
      statusCode >= 500 && process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err?.message || 'Request failed';
    reply.status(statusCode).send({ error: message });
  });

  const db = dbInstance || (await createServerDatabase());

  // Decorate fastify with database
  app.decorate('db', db);

  // Root welcome / status endpoint
  app.get('/', async () => {
    return {
      name: 'Inventory Management Central API',
      status: 'online',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      endpoints: {
        health: '/health',
        auth: '/api/v1/auth',
        devices: '/api/v1/devices',
        sync: '/api/v1/sync',
      },
    };
  });

  // Health check (verifies PostgreSQL connectivity)
  app.get('/health', async (_req, reply) => {
    try {
      await db.pool.query('SELECT 1');
      return { status: 'healthy', database: 'connected', timestamp: new Date().toISOString() };
    } catch {
      return reply.status(503).send({ status: 'unhealthy', database: 'disconnected', timestamp: new Date().toISOString() });
    }
  });

  // Register API routes
  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.register(deviceRoutes, { prefix: '/api/v1/devices' });
  await app.register(syncRoutes, { prefix: '/api/v1/sync' });

  return app;
}

if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  (async () => {
    try {
      const app = await buildApp();
      const port = Number(process.env.PORT || 4000);
      const host = process.env.HOST || '0.0.0.0';
      await app.listen({ port, host });
      console.log(`Inventory Management Central API running on http://${host}:${port}`);
    } catch (err: any) {
      if (err?.code === '28P01') {
        console.error('\n======================================================');
        console.error('❌ POSTGRESQL AUTHENTICATION FAILED (Error code: 28P01)');
        console.error('The password or username for your PostgreSQL server was rejected.');
        console.error(`Attempted Connection: ${process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/inventory_central'}`);
        console.error('\nHow to resolve:');
        console.error('1. Open .env in your project root: C:\\Projects\\InventoryManagement\\.env');
        console.error('2. Update DATABASE_URL with your PostgreSQL username and password:');
        console.error('   DATABASE_URL=postgresql://<username>:<password>@localhost:5432/<dbname>');
        console.error('   Example: DATABASE_URL=postgresql://postgres:MyRealPassword123@localhost:5432/inventory_central');
        console.error('3. Make sure the database exists in PostgreSQL (CREATE DATABASE inventory_central;)');
        console.error('======================================================\n');
      } else if (err?.code === '3D000') {
        console.error('\n======================================================');
        console.error('❌ POSTGRESQL DATABASE DOES NOT EXIST (Error code: 3D000)');
        console.error('The specified database was not found on your PostgreSQL server.');
        console.error('\nHow to resolve:');
        console.error('Run in psql or pgAdmin:');
        console.error('   CREATE DATABASE inventory_central;');
        console.error('======================================================\n');
      } else if (err?.code === 'ECONNREFUSED') {
        console.error('\n======================================================');
        console.error('❌ CANNOT CONNECT TO POSTGRESQL (Connection Refused)');
        console.error('PostgreSQL server is not running or not listening on the specified port.');
        console.error(`Target: ${process.env.DATABASE_URL || 'localhost:5432'}`);
        console.error('\nHow to resolve:');
        console.error('1. Start your PostgreSQL Windows service (services.msc -> postgresql-x64-XX)');
        console.error('2. Or verify your port in .env (DATABASE_URL=postgresql://postgres:...@localhost:5432/...)');
        console.error('======================================================\n');
      } else {
        console.error('Failed to start API:', err);
      }
      process.exit(1);
    }
  })();
}
