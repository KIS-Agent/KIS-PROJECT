import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import dotenv from 'dotenv';
import { createServerDatabase, ServerDbInstance } from '@inventory/database-server';
import { authRoutes } from './routes/auth.routes.js';
import { deviceRoutes } from './routes/devices.routes.js';
import { syncRoutes } from './routes/sync.routes.js';

dotenv.config();

export async function buildApp(dbInstance?: ServerDbInstance) {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
  });

  await app.register(cors, {
    origin: '*',
  });

  await app.register(jwt, {
    secret: process.env.JWT_SECRET || 'super-secret-enterprise-jwt-key-change-in-prod',
  });

  await app.register(rateLimit, {
    max: 500,
    timeWindow: '1 minute',
  });

  const db = dbInstance || (await createServerDatabase());

  // Decorate fastify with database
  app.decorate('db', db);

  // Health check
  app.get('/health', async () => {
    return { status: 'healthy', timestamp: new Date().toISOString() };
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
    } catch (err) {
      console.error('Failed to start API:', err);
      process.exit(1);
    }
  })();
}
