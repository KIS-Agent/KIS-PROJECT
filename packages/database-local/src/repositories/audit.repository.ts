import { Client } from '@libsql/client';
import { generateUUID, AuditLog, AuditLogDetails } from '@inventory/shared';

export class AuditRepository {
  constructor(private client: Client) {}

  /**
   * Records an immutable audit log entry.
   * Append-only by design: no UPDATE or DELETE operations exist for audit records.
   */
  async logAction(entry: {
    userId?: string;
    action: string;
    entityType: string;
    entityId: string;
    details: AuditLogDetails | Record<string, any>;
  }): Promise<AuditLog> {
    const id = generateUUID();
    const now = new Date().toISOString();
    const detailsJson = typeof entry.details === 'string' ? entry.details : JSON.stringify(entry.details);

    await this.client.execute({
      sql: `
        INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, details, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        id,
        entry.userId || null,
        entry.action,
        entry.entityType,
        entry.entityId,
        detailsJson,
        now,
      ],
    });

    return {
      id,
      userId: entry.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: typeof entry.details === 'object' ? (entry.details as AuditLogDetails) : JSON.parse(detailsJson),
      createdAt: now,
    };
  }

  /**
   * Retrieves audit logs in reverse chronological order.
   */
  async listAuditLogs(options?: {
    entityType?: string;
    entityId?: string;
    userId?: string;
    search?: string;
    limit?: number;
  }): Promise<AuditLog[]> {
    let sql = `
      SELECT al.*, u.username as user_name, u.full_name as user_full_name, u.role as user_role
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE 1=1
    `;
    const args: any[] = [];

    if (options?.entityType) {
      sql += ` AND al.entity_type = ?`;
      args.push(options.entityType);
    }

    if (options?.entityId) {
      sql += ` AND al.entity_id = ?`;
      args.push(options.entityId);
    }

    if (options?.userId) {
      sql += ` AND al.user_id = ?`;
      args.push(options.userId);
    }

    if (options?.search) {
      sql += ` AND (al.details LIKE ? OR al.action LIKE ? OR al.entity_type LIKE ? OR u.username LIKE ? OR u.full_name LIKE ?)`;
      const s = `%${options.search}%`;
      args.push(s, s, s, s, s);
    }

    sql += ` ORDER BY al.created_at DESC`;

    if (options?.limit) {
      sql += ` LIMIT ?`;
      args.push(options.limit);
    } else {
      sql += ` LIMIT 500`;
    }

    const res = await this.client.execute({ sql, args });

    return res.rows.map((row) => {
      let details: AuditLogDetails | undefined;
      if (row.details) {
        try {
          details = JSON.parse(String(row.details));
        } catch {
          details = { summary: String(row.details) };
        }
      }

      const username = row.user_name ? String(row.user_name) : details?.username;
      const userFullName = row.user_full_name ? String(row.user_full_name) : details?.userFullName;
      const userRole = row.user_role ? String(row.user_role) : details?.userRole;

      return {
        id: String(row.id),
        userId: row.user_id ? String(row.user_id) : undefined,
        username,
        userFullName,
        userRole,
        action: String(row.action),
        entityType: String(row.entity_type),
        entityId: String(row.entity_id),
        details,
        createdAt: String(row.created_at),
      };
    });
  }

  async getAuditLogById(id: string): Promise<AuditLog | null> {
    const res = await this.client.execute({
      sql: `
        SELECT al.*, u.username as user_name, u.full_name as user_full_name, u.role as user_role
        FROM audit_logs al
        LEFT JOIN users u ON al.user_id = u.id
        WHERE al.id = ?
      `,
      args: [id],
    });

    const row = res.rows[0];
    if (!row) return null;

    let details: AuditLogDetails | undefined;
    if (row.details) {
      try {
        details = JSON.parse(String(row.details));
      } catch {
        details = { summary: String(row.details) };
      }
    }

    return {
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : undefined,
      username: row.user_name ? String(row.user_name) : details?.username,
      userFullName: row.user_full_name ? String(row.user_full_name) : details?.userFullName,
      userRole: row.user_role ? String(row.user_role) : details?.userRole,
      action: String(row.action),
      entityType: String(row.entity_type),
      entityId: String(row.entity_id),
      details,
      createdAt: String(row.created_at),
    };
  }
}
