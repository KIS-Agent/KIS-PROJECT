import { Client } from '@libsql/client';
import crypto from 'crypto';
import {
  generateUUID,
  User,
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

export class UsersRepository {
  constructor(private client: Client) {}

  async createUser(
    username: string,
    fullName: string,
    password: string,
    role: UserRole
  ): Promise<User> {
    const id = generateUUID();
    const hash = hashPassword(password);
    const now = new Date().toISOString();

    await this.client.execute({
      sql: `
        INSERT INTO users (id, username, full_name, password_hash, role, active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?)
      `,
      args: [id, username.toLowerCase().trim(), fullName.trim(), hash, role, now, now],
    });

    return (await this.getUserById(id))!;
  }

  async getUserById(id: string): Promise<User | null> {
    const res = await this.client.execute({
      sql: `SELECT id, username, full_name, role, active, created_at, updated_at FROM users WHERE id = ?`,
      args: [id],
    });
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      username: String(row.username),
      fullName: String(row.full_name),
      role: row.role as UserRole,
      active: Boolean(row.active),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async getUserByUsername(username: string): Promise<{ user: User; passwordHash: string } | null> {
    const res = await this.client.execute({
      sql: `SELECT * FROM users WHERE username = ?`,
      args: [username.toLowerCase().trim()],
    });
    const row = res.rows[0];
    if (!row) return null;
    return {
      user: {
        id: String(row.id),
        username: String(row.username),
        fullName: String(row.full_name),
        role: row.role as UserRole,
        active: Boolean(row.active),
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
      },
      passwordHash: String(row.password_hash),
    };
  }

  async authenticateOffline(username: string, password: string): Promise<User | null> {
    const record = await this.getUserByUsername(username);
    if (!record || !record.user.active) return null;
    const isValid = verifyPassword(password, record.passwordHash);
    if (!isValid) return null;
    return record.user;
  }

  async listUsers(): Promise<User[]> {
    const res = await this.client.execute(`SELECT id, username, full_name, role, active, created_at, updated_at FROM users ORDER BY created_at ASC`);
    return res.rows.map((row) => ({
      id: String(row.id),
      username: String(row.username),
      fullName: String(row.full_name),
      role: row.role as UserRole,
      active: Boolean(row.active),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
  }

  async countUsers(): Promise<number> {
    const res = await this.client.execute(`SELECT COUNT(*) as count FROM users`);
    return Number(res.rows[0]?.count ?? 0);
  }

  async updateUser(
    id: string,
    updates: {
      username?: string;
      fullName?: string;
      password?: string;
      role?: UserRole;
      active?: boolean;
    }
  ): Promise<User> {
    const existing = await this.getUserById(id);
    if (!existing) {
      throw new Error('User not found');
    }

    const sets: string[] = [];
    const args: any[] = [];

    if (updates.username !== undefined && updates.username.trim() !== '') {
      const cleanUsername = updates.username.toLowerCase().trim();
      const existingWithUsername = await this.getUserByUsername(cleanUsername);
      if (existingWithUsername && existingWithUsername.user.id !== id) {
        throw new Error(`Username "${cleanUsername}" is already in use by another account.`);
      }
      sets.push('username = ?');
      args.push(cleanUsername);
    }

    if (updates.fullName !== undefined && updates.fullName.trim() !== '') {
      sets.push('full_name = ?');
      args.push(updates.fullName.trim());
    }

    if (updates.password !== undefined && updates.password.trim() !== '') {
      const hash = hashPassword(updates.password);
      sets.push('password_hash = ?');
      args.push(hash);
    }

    if (updates.role !== undefined) {
      sets.push('role = ?');
      args.push(updates.role);
    }

    if (updates.active !== undefined) {
      sets.push('active = ?');
      args.push(updates.active ? 1 : 0);
    }

    if (sets.length === 0) {
      return existing;
    }

    const now = new Date().toISOString();
    sets.push('updated_at = ?');
    args.push(now);

    args.push(id);

    await this.client.execute({
      sql: `UPDATE users SET ${sets.join(', ')} WHERE id = ?`,
      args,
    });

    return (await this.getUserById(id))!;
  }

  async deleteUser(id: string): Promise<boolean> {
    const existing = await this.getUserById(id);
    if (!existing) {
      throw new Error('User not found');
    }

    if (existing.role === UserRole.ADMIN) {
      const allUsers = await this.listUsers();
      const adminCount = allUsers.filter((u) => u.role === UserRole.ADMIN && u.active && u.id !== id).length;
      if (adminCount === 0) {
        throw new Error('Cannot delete or remove the only remaining Administrator account.');
      }
    }

    await this.client.execute({
      sql: `DELETE FROM users WHERE id = ?`,
      args: [id],
    });

    return true;
  }
}
