import { FastifyPluginAsync } from 'fastify';
import crypto from 'crypto';
import {
  generateUUID,
  loginSchema,
  firstRunSetupSchema,
  UserRole,
} from '@inventory/shared';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, hash: string): boolean {
  const [salt, key] = hash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  // Ensure server_users table exists if migrations haven't created it yet
  try {
    const tableCheck = await (app as any).db.pool.query(
      `SELECT 1 FROM information_schema.tables WHERE table_name = 'server_users'`
    );
    if (tableCheck.rows.length === 0) {
      await (app as any).db.pool.query(`
        CREATE TABLE IF NOT EXISTS server_users (
          id UUID PRIMARY KEY,
          username VARCHAR(100) NOT NULL UNIQUE,
          full_name VARCHAR(200) NOT NULL,
          password_hash TEXT NOT NULL,
          role VARCHAR(30) NOT NULL,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    }
  } catch (err: any) {
    if (err?.code !== '23505') throw err;
  }

  app.post('/setup', async (req, reply) => {
    const parse = firstRunSetupSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.status(400).send({ error: parse.error.format() });
    }
    const input = parse.data;

    const countRes = await (app as any).db.pool.query(`SELECT COUNT(*) as count FROM server_users`);
    if (Number(countRes.rows[0].count) > 0) {
      return reply.status(400).send({ error: 'System is already configured. Setup cannot be re-run.' });
    }

    const businessId = generateUUID();
    const adminId = generateUUID();
    const hash = hashPassword(input.adminPassword);

    await (app as any).db.pool.query(
      `
      INSERT INTO server_users (id, username, full_name, password_hash, role, active, created_at)
      VALUES ($1, $2, $3, $4, 'ADMIN', TRUE, NOW())
    `,
      [adminId, input.adminUsername.toLowerCase().trim(), input.adminFullName.trim(), hash]
    );

    const deviceId = generateUUID();
    await (app as any).db.pool.query(
      `
      INSERT INTO registered_devices (id, device_code, device_name, business_id, enrolled_at, last_seen_at, is_revoked)
      VALUES ($1, $2, $3, $4, NOW(), NOW(), FALSE)
    `,
      [deviceId, input.initialDeviceCode.toUpperCase().trim(), input.initialDeviceName, businessId]
    );

    const token = app.jwt.sign({
      id: adminId,
      username: input.adminUsername,
      fullName: input.adminFullName,
      role: UserRole.ADMIN,
    });

    return reply.status(201).send({
      message: 'Initial system setup completed successfully.',
      user: {
        id: adminId,
        username: input.adminUsername,
        fullName: input.adminFullName,
        role: UserRole.ADMIN,
      },
      device: {
        id: deviceId,
        deviceCode: input.initialDeviceCode,
        deviceName: input.initialDeviceName,
      },
      businessId,
      token,
    });
  });

  app.post('/login', async (req, reply) => {
    const body = (req.body as any) || {};
    const parse = loginSchema.safeParse({ username: body.username, password: body.password });
    if (!parse.success) {
      return reply.status(400).send({ error: 'Invalid username or password format' });
    }
    const { username, password } = parse.data;
    const deviceCode = typeof body.deviceCode === 'string' ? body.deviceCode.trim() : '';
    const deviceName = typeof body.deviceName === 'string' ? body.deviceName.trim() : 'Desktop Terminal';

    const res = await (app as any).db.pool.query(
      `SELECT * FROM server_users WHERE username = $1`,
      [username.toLowerCase().trim()]
    );
    const user = res.rows[0];

    if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
      return reply.status(401).send({ error: 'Invalid credentials or inactive account' });
    }

    if (deviceCode) {
      const devRes = await (app as any).db.pool.query(
        `SELECT id, is_revoked FROM registered_devices WHERE device_code = $1`,
        [deviceCode]
      );
      if (devRes.rows.length > 0 && devRes.rows[0].is_revoked) {
        return reply.status(403).send({ error: 'This device has been revoked by the administrator' });
      }
      if (devRes.rows.length === 0) {
        await (app as any).db.pool.query(
          `INSERT INTO registered_devices (id, device_code, device_name, business_id, enrolled_at, last_seen_at, is_revoked)
           VALUES ($1, $2, $3, $4, NOW(), NOW(), FALSE)
           ON CONFLICT (device_code) DO NOTHING`,
          [generateUUID(), deviceCode, deviceName || 'Desktop Terminal', generateUUID()]
        );
      } else {
        await (app as any).db.pool.query(
          `UPDATE registered_devices SET last_seen_at = NOW(), device_name = COALESCE(NULLIF($2, ''), device_name) WHERE device_code = $1`,
          [deviceCode, deviceName]
        );
      }
    }

    const token = app.jwt.sign({
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
      deviceCode: deviceCode || undefined,
    });

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.full_name,
        role: user.role,
      },
    };
  });

  // Sync/refresh token — requires either an already-valid JWT OR valid username+password
  app.post('/sync-token', async (req, reply) => {
    const body = (req.body as any) || {};
    const deviceCode = typeof body.deviceCode === 'string' ? body.deviceCode.trim() : '';
    const deviceName = typeof body.deviceName === 'string' ? body.deviceName.trim() : 'Desktop Terminal';

    let authUser: any = null;
    try {
      authUser = await req.jwtVerify();
    } catch {
      // Fallback: allow credential-based token exchange if username + password are provided
      if (body.username && body.password) {
        const res = await (app as any).db.pool.query(
          `SELECT * FROM server_users WHERE username = $1`,
          [String(body.username).toLowerCase().trim()]
        );
        const user = res.rows[0];
        if (user && user.active && verifyPassword(String(body.password), user.password_hash)) {
          authUser = {
            id: user.id,
            username: user.username,
            fullName: user.full_name,
            role: user.role,
          };
        }
      }
    }

    if (!authUser) {
      return reply.status(401).send({ error: 'Authentication required to acquire sync token' });
    }

    if (!deviceCode) {
      return reply.status(400).send({ error: 'deviceCode required' });
    }

    const devRes = await (app as any).db.pool.query(
      `SELECT id, is_revoked FROM registered_devices WHERE device_code = $1`,
      [deviceCode]
    );

    if (devRes.rows.length > 0 && devRes.rows[0].is_revoked) {
      return reply.status(403).send({ error: 'This device has been revoked by the administrator' });
    }

    let deviceId = devRes.rows[0]?.id;
    if (!deviceId) {
      deviceId = generateUUID();
      await (app as any).db.pool.query(
        `INSERT INTO registered_devices (id, device_code, device_name, business_id, enrolled_at, last_seen_at, is_revoked)
         VALUES ($1, $2, $3, $4, NOW(), NOW(), FALSE)
         ON CONFLICT (device_code) DO NOTHING`,
        [deviceId, deviceCode, deviceName, generateUUID()]
      );
    }

    const token = app.jwt.sign({
      id: authUser.id,
      username: authUser.username,
      fullName: authUser.fullName,
      role: authUser.role,
      deviceId,
      deviceCode,
    });

    return { token };
  });

  // Admin-only: sync user creation/update to central server_users so staff can log in across devices
  app.post('/users/sync', async (req, reply) => {
    let decoded: any;
    try {
      decoded = await req.jwtVerify();
    } catch {
      return reply.status(401).send({ error: 'Unauthorized' });
    }
    if (decoded.role !== UserRole.ADMIN) {
      return reply.status(403).send({ error: 'Admin role required' });
    }

    const { username, fullName, password, role, active = true } = (req.body as any) || {};
    if (!username || !fullName || !role) {
      return reply.status(400).send({ error: 'username, fullName, and role are required' });
    }

    const normUsername = String(username).toLowerCase().trim();
    const existing = await (app as any).db.pool.query(
      `SELECT id FROM server_users WHERE username = $1`,
      [normUsername]
    );

    if (existing.rows.length > 0) {
      if (password) {
        const hash = hashPassword(String(password));
        await (app as any).db.pool.query(
          `UPDATE server_users SET full_name = $2, password_hash = $3, role = $4, active = $5 WHERE username = $1`,
          [normUsername, String(fullName).trim(), hash, role, Boolean(active)]
        );
      } else {
        await (app as any).db.pool.query(
          `UPDATE server_users SET full_name = $2, role = $3, active = $4 WHERE username = $1`,
          [normUsername, String(fullName).trim(), role, Boolean(active)]
        );
      }
      return { synced: true, action: 'updated' };
    }

    if (!password) {
      return reply.status(400).send({ error: 'password is required when creating a new central user' });
    }

    const hash = hashPassword(String(password));
    await (app as any).db.pool.query(
      `INSERT INTO server_users (id, username, full_name, password_hash, role, active, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [generateUUID(), normUsername, String(fullName).trim(), hash, role, Boolean(active)]
    );
    return reply.status(201).send({ synced: true, action: 'created' });
  });

  app.get('/me', async (req, reply) => {
    try {
      const decoded: any = await req.jwtVerify();
      return { user: decoded };
    } catch {
      return reply.status(401).send({ error: 'Unauthorized' });
    }
  });
};
