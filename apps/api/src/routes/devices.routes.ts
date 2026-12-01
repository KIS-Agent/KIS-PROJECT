import { FastifyPluginAsync } from 'fastify';
import { generateUUID, UserRole } from '@inventory/shared';

export const deviceRoutes: FastifyPluginAsync = async (app) => {
  app.post('/enroll', async (req, reply) => {
    let authUser: any;
    try {
      authUser = await req.jwtVerify();
    } catch {
      return reply.status(401).send({ error: 'Authentication required for device enrollment' });
    }

    const body = (req.body as any) || {};
    const deviceName = body.deviceName || 'Client Workstation';

    // Calculate next device code
    const countRes = await (app as any).db.pool.query(`SELECT COUNT(*) as count FROM registered_devices`);
    const count = Number(countRes.rows[0].count);
    const deviceCode = `PC${(count + 1).toString().padStart(2, '0')}`;

    const deviceId = generateUUID();
    const businessId = body.businessId || generateUUID();

    await (app as any).db.pool.query(
      `
      INSERT INTO registered_devices (id, device_code, device_name, business_id, enrolled_at, last_seen_at, is_revoked)
      VALUES ($1, $2, $3, $4, NOW(), NOW(), FALSE)
    `,
      [deviceId, deviceCode, deviceName, businessId]
    );

    return reply.status(201).send({
      deviceId,
      deviceCode,
      deviceName,
      businessId,
      enrolledAt: new Date().toISOString(),
    });
  });

  app.get('/list', async (req, reply) => {
    try {
      const decoded: any = await req.jwtVerify();
      if (decoded.role !== UserRole.ADMIN) {
        return reply.status(403).send({ error: 'Admin role required' });
      }
    } catch {
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    const res = await (app as any).db.pool.query(
      `SELECT id, device_code, device_name, business_id, enrolled_at, last_seen_at, is_revoked FROM registered_devices ORDER BY enrolled_at ASC`
    );

    return res.rows.map((r: any) => ({
      id: r.id,
      deviceCode: r.device_code,
      deviceName: r.device_name,
      businessId: r.business_id,
      enrolledAt: new Date(r.enrolled_at).toISOString(),
      lastSeenAt: new Date(r.last_seen_at).toISOString(),
      isRevoked: Boolean(r.is_revoked),
    }));
  });

  app.post('/:id/revoke', async (req, reply) => {
    try {
      const decoded: any = await req.jwtVerify();
      if (decoded.role !== UserRole.ADMIN) {
        return reply.status(403).send({ error: 'Admin role required' });
      }
    } catch {
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    const { id } = req.params as { id: string };
    await (app as any).db.pool.query(`UPDATE registered_devices SET is_revoked = TRUE WHERE id = $1`, [id]);
    return { message: 'Device revoked successfully' };
  });

  app.post('/:id/restore', async (req, reply) => {
    try {
      const decoded: any = await req.jwtVerify();
      if (decoded.role !== UserRole.ADMIN) {
        return reply.status(403).send({ error: 'Admin role required' });
      }
    } catch {
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    const { id } = req.params as { id: string };
    await (app as any).db.pool.query(`UPDATE registered_devices SET is_revoked = FALSE WHERE id = $1`, [id]);
    return { message: 'Device access restored successfully' };
  });
};
