import { Client } from '@libsql/client';
import {
  generateUUID,
  formatDocumentNumber,
  StockMovement,
  StockAdjustment,
  StockAdjustmentInput,
  MovementType,
  DocumentType,
  SyncStatus,
  OperationType,
} from '@inventory/shared';

export class StockRepository {
  constructor(private client: Client) {}

  async getNextAdjustmentDocNumber(deviceCode: string): Promise<string> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) as count FROM stock_adjustments WHERE doc_number LIKE ?`,
      args: [`ADJ-${deviceCode}-%`],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return formatDocumentNumber('ADJ', deviceCode, count + 1);
  }

  async recordStockAdjustment(
    input: StockAdjustmentInput,
    userId: string,
    deviceCode: string
  ): Promise<StockAdjustment> {
    const adjId = generateUUID();
    const docNumber = await this.getNextAdjustmentDocNumber(deviceCode);
    const now = new Date().toISOString();

    const signedGrams = input.adjustmentType === 'INCREASE' ? input.quantityGrams : -input.quantityGrams;

    const batch: Array<{ sql: string; args: any[] }> = [
      {
        sql: `
          INSERT INTO stock_adjustments (
            id, doc_number, product_id, adjustment_type, quantity_grams,
            reason, adjusted_by_user_id, sync_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
        `,
        args: [
          adjId,
          docNumber,
          input.productId,
          input.adjustmentType,
          input.quantityGrams,
          input.reason,
          userId,
          now,
        ],
      },
      {
        sql: `
          INSERT INTO stock_movements (
            id, product_id, movement_type, quantity_grams, unit_cost_cents,
            reference_doc_type, reference_doc_id, reference_doc_no, notes, created_at
          ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
        `,
        args: [
          generateUUID(),
          input.productId,
          MovementType.ADJUSTMENT,
          signedGrams,
          DocumentType.STOCK_ADJUSTMENT,
          adjId,
          docNumber,
          `Stock Adjustment: ${input.reason}`,
          now,
        ],
      },
      {
        sql: `
          INSERT INTO sync_outbox (
            id, operation_id, device_id, operation_type, entity_type,
            entity_id, payload, attempts, status, created_at
          ) VALUES (?, ?, ?, ?, 'stock_adjustment', ?, ?, 0, 'PENDING', ?)
        `,
        args: [
          generateUUID(),
          generateUUID(),
          deviceCode,
          OperationType.CREATE_STOCK_ADJUSTMENT,
          adjId,
          JSON.stringify({
            adjId,
            docNumber,
            productId: input.productId,
            adjustmentType: input.adjustmentType,
            quantityGrams: input.quantityGrams,
            reason: input.reason,
            userId,
          }),
          now,
        ],
      },
    ];

    await this.client.batch(batch, 'write');
    return (await this.getAdjustmentById(adjId))!;
  }

  async getAdjustmentById(id: string): Promise<StockAdjustment | null> {
    const res = await this.client.execute({
      sql: `SELECT * FROM stock_adjustments WHERE id = ?`,
      args: [id],
    });
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      docNumber: String(row.doc_number),
      productId: String(row.product_id),
      adjustmentType: row.adjustment_type as 'INCREASE' | 'DECREASE',
      quantityGrams: Number(row.quantity_grams),
      reason: String(row.reason),
      adjustedByUserId: String(row.adjusted_by_user_id),
      syncStatus: row.sync_status as SyncStatus,
      createdAt: String(row.created_at),
    };
  }

  async listStockMovements(options?: {
    productId?: string;
    movementType?: MovementType;
    limit?: number;
  }): Promise<StockMovement[]> {
    let sql = `SELECT * FROM stock_movements WHERE 1=1`;
    const args: any[] = [];

    if (options?.productId) {
      sql += ` AND product_id = ?`;
      args.push(options.productId);
    }
    if (options?.movementType) {
      sql += ` AND movement_type = ?`;
      args.push(options.movementType);
    }

    sql += ` ORDER BY created_at DESC LIMIT ?`;
    args.push(options?.limit || 100);

    const res = await this.client.execute({ sql, args });

    return res.rows.map((row) => ({
      id: String(row.id),
      productId: String(row.product_id),
      movementType: row.movement_type as MovementType,
      quantityGrams: Number(row.quantity_grams),
      unitCostCents: Number(row.unit_cost_cents),
      referenceDocType: row.reference_doc_type ? (row.reference_doc_type as DocumentType) : undefined,
      referenceDocId: row.reference_doc_id ? String(row.reference_doc_id) : undefined,
      referenceDocNo: row.reference_doc_no ? String(row.reference_doc_no) : undefined,
      notes: row.notes ? String(row.notes) : undefined,
      createdAt: String(row.created_at),
    }));
  }
}
