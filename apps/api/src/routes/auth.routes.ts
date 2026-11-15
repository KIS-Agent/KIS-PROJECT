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
  // Setup users table in postgres if needed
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
    const parse = loginSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'Invalid username or password format' });
    }
    const { username, password } = parse.data;

    const res = await (app as any).db.pool.query(
      `SELECT * FROM server_users WHERE username = $1`,
      [username.toLowerCase().trim()]
    );
    const user = res.rows[0];

    if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
      return reply.status(401).send({ error: 'Invalid credentials or inactive account' });
    }

    const token = app.jwt.sign({
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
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

  app.get('/me', async (req, reply) => {
    try {
      const decoded: any = await req.jwtVerify();
      return { user: decoded };
    } catch {
      return reply.status(401).send({ error: 'Unauthorized' });
    }
  });
};
