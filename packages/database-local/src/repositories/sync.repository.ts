import { Client } from '@libsql/client';
import {
  generateUUID,
  OutboxOperation,
  SyncCursor,
  SyncConflict,
  SyncStatus,
  ConflictStatus,
  OperationType,
  DocumentType,
  MovementType,
} from '@inventory/shared';

export class SyncRepository {
  constructor(private client: Client) {}

  async getPendingOutboxOperations(limit = 50): Promise<OutboxOperation[]> {
    const res = await this.client.execute({
      sql: `
        SELECT * FROM sync_outbox
        WHERE status = 'PENDING'
        ORDER BY created_at ASC
        LIMIT ?
      `,
      args: [limit],
    });

    return res.rows.map((row) => ({
      id: String(row.id),
      operationId: String(row.operation_id),
      deviceId: String(row.device_id),
      operationType: row.operation_type as OperationType,
      entityType: String(row.entity_type),
      entityId: String(row.entity_id),
      payload: JSON.parse(String(row.payload)),
      attempts: Number(row.attempts),
      lastAttemptAt: row.last_attempt_at ? String(row.last_attempt_at) : undefined,
      status: row.status as SyncStatus,
      error: row.error ? String(row.error) : undefined,
      createdAt: String(row.created_at),
    }));
  }

  async getPendingCount(): Promise<number> {
    const res = await this.client.execute(`SELECT COUNT(*) as count FROM sync_outbox WHERE status = 'PENDING'`);
    return Number(res.rows[0]?.count ?? 0);
  }

  async markOperationSynced(operationId: string, entityType: string, entityId: string): Promise<void> {
    const now = new Date().toISOString();
    const batch: Array<{ sql: string; args: any[] }> = [
      {
        sql: `UPDATE sync_outbox SET status = 'SYNCED', last_attempt_at = ? WHERE operation_id = ?`,
        args: [now, operationId],
      },
    ];

    // Also update sync_status on the entity table itself
    if (entityType === 'purchase') {
      batch.push({
        sql: `UPDATE purchases SET sync_status = 'SYNCED', updated_at = ? WHERE id = ?`,
        args: [now, entityId],
      });
    } else if (entityType === 'sale') {
      batch.push({
        sql: `UPDATE sales SET sync_status = 'SYNCED', updated_at = ? WHERE id = ?`,
        args: [now, entityId],
      });
    } else if (entityType === 'vendor_payment') {
      batch.push({
        sql: `UPDATE vendor_payments SET sync_status = 'SYNCED' WHERE id = ?`,
        args: [entityId],
      });
    } else if (entityType === 'customer_receipt') {
      batch.push({
        sql: `UPDATE customer_receipts SET sync_status = 'SYNCED' WHERE id = ?`,
        args: [entityId],
      });
    } else if (entityType === 'shop_expense') {
      batch.push({
        sql: `UPDATE shop_expenses SET sync_status = 'SYNCED' WHERE id = ?`,
        args: [entityId],
      });
    } else if (entityType === 'stock_adjustment') {
      batch.push({
        sql: `UPDATE stock_adjustments SET sync_status = 'SYNCED' WHERE id = ?`,
        args: [entityId],
      });
    }

    await this.client.batch(batch, 'write');
  }

  async markOperationFailed(operationId: string, error: string): Promise<void> {
    const now = new Date().toISOString();
    await this.client.execute({
      sql: `
        UPDATE sync_outbox SET
          status = 'PENDING',
          attempts = attempts + 1,
          last_attempt_at = ?,
          error = ?
        WHERE operation_id = ?
      `,
      args: [now, error, operationId],
    });
  }

  async getSyncCursor(deviceId: string): Promise<number> {
    const res = await this.client.execute({
      sql: `SELECT last_pulled_revision FROM sync_cursor WHERE device_id = ?`,
      args: [deviceId],
    });
    return Number(res.rows[0]?.last_pulled_revision ?? 0);
  }

  async updateSyncCursor(deviceId: string, revision: number): Promise<void> {
    const now = new Date().toISOString();
    await this.client.execute({
      sql: `
        INSERT INTO sync_cursor (id, device_id, last_pulled_revision, last_sync_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          last_pulled_revision = excluded.last_pulled_revision,
          last_sync_at = excluded.last_sync_at
      `,
      args: [deviceId, deviceId, revision, now],
    });
  }

  async recordConflict(
    operationId: string,
    entityType: string,
    entityId: string,
    conflictReason: string,
    localPayload: any,
    remotePayload: any
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.client.execute({
      sql: `
        INSERT INTO sync_conflicts (
          id, operation_id, entity_type, entity_id, conflict_reason,
          local_payload, remote_payload, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
      `,
      args: [
        generateUUID(),
        operationId,
        entityType,
        entityId,
        conflictReason,
        JSON.stringify(localPayload),
        JSON.stringify(remotePayload),
        now,
      ],
    });
  }

  async listOpenConflicts(): Promise<SyncConflict[]> {
    const res = await this.client.execute(`SELECT * FROM sync_conflicts WHERE status = 'OPEN' ORDER BY created_at DESC`);
    return res.rows.map((row) => ({
      id: String(row.id),
      operationId: String(row.operation_id),
      entityType: String(row.entity_type),
      entityId: String(row.entity_id),
      conflictReason: String(row.conflict_reason),
      localPayload: JSON.parse(String(row.local_payload)),
      remotePayload: JSON.parse(String(row.remote_payload)),
      status: row.status as ConflictStatus,
      resolvedByUserId: row.resolved_by_user_id ? String(row.resolved_by_user_id) : undefined,
      resolutionPayload: row.resolution_payload ? JSON.parse(String(row.resolution_payload)) : undefined,
      createdAt: String(row.created_at),
      resolvedAt: row.resolved_at ? String(row.resolved_at) : undefined,
    }));
  }

  async resolveConflict(
    conflictId: string,
    status: ConflictStatus,
    userId: string,
    resolutionPayload?: any
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.client.execute({
      sql: `
        UPDATE sync_conflicts SET
          status = ?,
          resolved_by_user_id = ?,
          resolution_payload = ?,
          resolved_at = ?
        WHERE id = ?
      `,
      args: [status, userId, resolutionPayload ? JSON.stringify(resolutionPayload) : null, now, conflictId],
    });
  }

  /**
   * Applies an incoming change-log record from central PostgreSQL into the local SQLite database.
   */
  async applyRemoteChange(change: {
    revision: number;
    entityType: string;
    entityId: string;
    operationType: string;
    payload: any;
    originDeviceId: string;
  }, localDeviceId: string): Promise<void> {
    // If the change originated from this exact device, skip re-applying (already local)
    if (change.originDeviceId === localDeviceId) {
      return;
    }

    const p = change.payload;
    const now = new Date().toISOString();

    if (change.operationType === OperationType.UPSERT_PARTY) {
      await this.client.execute({
        sql: `
          INSERT INTO parties (
            id, code, name, phone, address, is_vendor, is_customer,
            opening_payable_cents, opening_receivable_cents, notes, active,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            code = excluded.code,
            name = excluded.name,
            phone = excluded.phone,
            address = excluded.address,
            is_vendor = excluded.is_vendor,
            is_customer = excluded.is_customer,
            opening_payable_cents = excluded.opening_payable_cents,
            opening_receivable_cents = excluded.opening_receivable_cents,
            notes = excluded.notes,
            active = excluded.active,
            updated_at = excluded.updated_at
        `,
        args: [
          change.entityId,
          p.code,
          p.name,
          p.phone || null,
          p.address || null,
          p.isVendor ? 1 : 0,
          p.isCustomer ? 1 : 0,
          p.openingPayableCents || 0,
          p.openingReceivableCents || 0,
          p.notes || null,
          p.active !== false ? 1 : 0,
          p.createdAt || now,
          now,
        ],
      });
    } else if (change.operationType === OperationType.UPSERT_PRODUCT) {
      await this.client.execute({
        sql: `
          INSERT INTO products (
            id, code, name, sku, unit, opening_quantity_grams,
            opening_value_cents, reorder_threshold_grams, active,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            code = excluded.code,
            name = excluded.name,
            sku = excluded.sku,
            unit = excluded.unit,
            opening_quantity_grams = excluded.opening_quantity_grams,
            opening_value_cents = excluded.opening_value_cents,
            reorder_threshold_grams = excluded.reorder_threshold_grams,
            active = excluded.active,
            updated_at = excluded.updated_at
        `,
        args: [
          change.entityId,
          p.code,
          p.name,
          p.sku || null,
          p.unit || 'KG',
          p.openingQuantityGrams || 0,
          p.openingValueCents || 0,
          p.reorderThresholdGrams || null,
          p.active !== false ? 1 : 0,
          p.createdAt || now,
          now,
        ],
      });
    } else if (change.operationType === OperationType.CREATE_PURCHASE) {
      const batch: Array<{ sql: string; args: any[] }> = [
        {
          sql: `
            INSERT OR REPLACE INTO purchases (
              id, doc_number, supplier_voucher_no, purchase_date, vendor_id,
              total_amount_cents, paid_amount_cents, remaining_amount_cents,
              payment_status, payment_method, notes, created_by_user_id,
              is_cancelled, sync_status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'SYNCED', ?, ?)
          `,
          args: [
            p.purchaseId || change.entityId,
            p.docNumber,
            p.supplierVoucherNo || null,
            p.purchaseDate,
            p.vendorId,
            p.totalAmountCents,
            p.paidAmountCents || 0,
            p.remainingAmountCents,
            p.paymentStatus,
            p.paymentMethod || null,
            p.notes || null,
            p.userId || 'system',
            now,
            now,
          ],
        },
      ];

      if (p.items && Array.isArray(p.items)) {
        for (const item of p.items) {
          batch.push({
            sql: `
              INSERT INTO purchase_items (id, purchase_id, product_id, quantity_grams, rate_per_kg_cents, line_total_cents)
              VALUES (?, ?, ?, ?, ?, ?)
            `,
            args: [
              generateUUID(),
              p.purchaseId || change.entityId,
              item.productId,
              item.quantityGrams,
              item.ratePerKgCents,
              Math.round((item.quantityGrams * item.ratePerKgCents) / 1000),
            ],
          });

          batch.push({
            sql: `
              INSERT INTO stock_movements (
                id, product_id, movement_type, quantity_grams, unit_cost_cents,
                reference_doc_type, reference_doc_id, reference_doc_no, notes, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            args: [
              generateUUID(),
              item.productId,
              MovementType.PURCHASE,
              item.quantityGrams,
              item.ratePerKgCents,
              DocumentType.PURCHASE,
              p.purchaseId || change.entityId,
              p.docNumber,
              `Synced Purchase ${p.docNumber}`,
              now,
            ],
          });
        }
      }

      await this.client.batch(batch, 'write');
    }
  }
}
