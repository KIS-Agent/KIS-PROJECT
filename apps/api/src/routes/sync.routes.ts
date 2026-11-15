import { FastifyPluginAsync } from 'fastify';
import { UserRole } from '@inventory/shared';
import { CentralSyncEngine } from '@inventory/database-server';

export const syncRoutes: FastifyPluginAsync = async (app) => {
  const syncEngine = new CentralSyncEngine((app as any).db.pool);

  // Authenticate and check device status helper
  async function authenticateDeviceAndUser(req: any, reply: any, deviceId: string): Promise<UserRole | null> {
    let authUser: any;
    try {
      authUser = await req.jwtVerify();
    } catch {
      reply.status(401).send({ error: 'Valid session required for synchronization' });
      return null;
    }

    // Check device revocation
    const devRes = await (app as any).db.pool.query(
      `SELECT is_revoked FROM registered_devices WHERE device_code = $1 OR id::text = $1`,
      [deviceId]
    );

    if (devRes.rows.length > 0 && devRes.rows[0].is_revoked) {
      reply.status(403).send({ error: 'This device has been revoked by the administrator' });
      return null;
    }

    // Update last seen
    await (app as any).db.pool.query(
      `UPDATE registered_devices SET last_seen_at = NOW() WHERE device_code = $1 OR id::text = $1`,
      [deviceId]
    );

    return authUser.role as UserRole;
  }

  app.post('/push', async (req, reply) => {
    const body = (req.body as any) || {};
    const { deviceId, operations } = body;

    if (!deviceId || !Array.isArray(operations)) {
      return reply.status(400).send({ error: 'Invalid push payload: deviceId and operations array required' });
    }

    const userRole = await authenticateDeviceAndUser(req, reply, deviceId);
    if (!userRole) return;

    const results = await syncEngine.applyPushedOperations(deviceId, operations, userRole);
    return { results };
  });

  app.get('/pull', async (req, reply) => {
    const query = (req.query as any) || {};
    const deviceId = query.deviceId;
    const cursor = Number(query.cursor || 0);
    const limit = Number(query.limit || 100);

    if (!deviceId) {
      return reply.status(400).send({ error: 'deviceId query parameter is required' });
    }

    const userRole = await authenticateDeviceAndUser(req, reply, deviceId);
    if (!userRole) return;

    const pullResult = await syncEngine.pullChanges(deviceId, cursor, userRole, limit);
    return pullResult;
  });
};
