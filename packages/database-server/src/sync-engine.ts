import { Pool } from 'pg';
import {
  generateUUID,
  UserRole,
  OperationType,
  OutboxOperation,
  MovementType,
  DocumentType,
} from '@inventory/shared';

export interface PushResultItem {
  operationId: string;
  status: 'ACCEPTED' | 'DUPLICATE' | 'CONFLICT' | 'REJECTED';
  revision?: number;
  reason?: string;
}

export interface PullChangesResult {
  changes: Array<{
    revision: number;
    entityType: string;
    entityId: string;
    operationType: string;
    payload: any;
    originDeviceId: string;
    createdAt: string;
  }>;
  highestRevision: number;
  hasMore: boolean;
}

export class CentralSyncEngine {
  constructor(private pool: Pool) {}

  async applyPushedOperations(
    deviceId: string,
    operations: OutboxOperation[],
    userRole: UserRole
  ): Promise<PushResultItem[]> {
    const results: PushResultItem[] = [];

    for (const op of operations) {
      // 1. Idempotency Check
      const existingRes = await this.pool.query(
        `SELECT result_status FROM processed_operations WHERE operation_id = $1`,
        [op.operationId]
      );

      if (existingRes.rows.length > 0) {
        results.push({
          operationId: op.operationId,
          status: 'DUPLICATE',
        });
        continue;
      }

      // 2. Permission Check
      if (userRole === UserRole.EMPLOYEE) {
        const forbiddenTypes = [
          OperationType.CREATE_SALE,
          OperationType.CANCEL_SALE,
          OperationType.RECORD_CUSTOMER_RECEIPT,
          OperationType.CREATE_SHOP_EXPENSE,
          OperationType.CREATE_STOCK_ADJUSTMENT,
        ];
        if (forbiddenTypes.includes(op.operationType)) {
          results.push({
            operationId: op.operationId,
            status: 'REJECTED',
            reason: 'User role EMPLOYEE not authorized for this operation',
          });
          continue;
        }
      }

      // 3. Process Transactionally
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');

        let visibilityRole = 'EMPLOYEE';
        if (
          op.operationType === OperationType.CREATE_SALE ||
          op.operationType === OperationType.CANCEL_SALE ||
          op.operationType === OperationType.RECORD_CUSTOMER_RECEIPT ||
          op.operationType === OperationType.CREATE_SHOP_EXPENSE
        ) {
          visibilityRole = 'ADMIN';
        }

        const payload = typeof op.payload === 'string' ? JSON.parse(op.payload) : op.payload;

        // Apply entity updates
        if (op.operationType === OperationType.UPSERT_PARTY) {
          await client.query(
            `
            INSERT INTO parties (
              id, code, name, phone, address, is_vendor, is_customer,
              opening_payable_cents, opening_receivable_cents, notes, active,
              created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
            ON CONFLICT (id) DO UPDATE SET
              code = EXCLUDED.code,
              name = EXCLUDED.name,
              phone = EXCLUDED.phone,
              address = EXCLUDED.address,
              is_vendor = EXCLUDED.is_vendor,
              is_customer = EXCLUDED.is_customer,
              opening_payable_cents = EXCLUDED.opening_payable_cents,
              opening_receivable_cents = EXCLUDED.opening_receivable_cents,
              notes = EXCLUDED.notes,
              active = EXCLUDED.active,
              updated_at = NOW()
          `,
            [
              op.entityId,
              payload.code,
              payload.name,
              payload.phone || null,
              payload.address || null,
              Boolean(payload.isVendor),
              Boolean(payload.isCustomer),
              payload.openingPayableCents || 0,
              payload.openingReceivableCents || 0,
              payload.notes || null,
              payload.active !== false,
            ]
          );
        } else if (op.operationType === OperationType.UPSERT_PRODUCT) {
          await client.query(
            `
            INSERT INTO products (
              id, code, name, sku, unit, opening_quantity_grams,
              opening_value_cents, reorder_threshold_grams, active,
              created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
            ON CONFLICT (id) DO UPDATE SET
              code = EXCLUDED.code,
              name = EXCLUDED.name,
              sku = EXCLUDED.sku,
              unit = EXCLUDED.unit,
              opening_quantity_grams = EXCLUDED.opening_quantity_grams,
              opening_value_cents = EXCLUDED.opening_value_cents,
              reorder_threshold_grams = EXCLUDED.reorder_threshold_grams,
              active = EXCLUDED.active,
              updated_at = NOW()
          `,
            [
              op.entityId,
              payload.code,
              payload.name,
              payload.sku || null,
              payload.unit || 'KG',
              payload.openingQuantityGrams || 0,
              payload.openingValueCents || 0,
              payload.reorderThresholdGrams || null,
              payload.active !== false,
            ]
          );
        } else if (op.operationType === OperationType.CREATE_PURCHASE) {
          await client.query(
            `
            INSERT INTO purchases (
              id, doc_number, supplier_voucher_no, purchase_date, vendor_id,
              total_amount_cents, paid_amount_cents, remaining_amount_cents,
              payment_status, payment_method, notes, created_by_user_id,
              is_cancelled, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, FALSE, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `,
            [
              payload.purchaseId || op.entityId,
              payload.docNumber,
              payload.supplierVoucherNo || null,
              payload.purchaseDate,
              payload.vendorId,
              payload.totalAmountCents,
              payload.paidAmountCents || 0,
              payload.remainingAmountCents,
              payload.paymentStatus,
              payload.paymentMethod || null,
              payload.notes || null,
              payload.userId || payload.createdByUserId,
            ]
          );

          if (payload.items && Array.isArray(payload.items)) {
            for (const itm of payload.items) {
              const lineTotal = Math.round((itm.quantityGrams * itm.ratePerKgCents) / 1000);
              await client.query(
                `
                INSERT INTO purchase_items (id, purchase_id, product_id, quantity_grams, rate_per_kg_cents, line_total_cents)
                VALUES ($1, $2, $3, $4, $5, $6)
              `,
                [
                  generateUUID(),
                  payload.purchaseId || op.entityId,
                  itm.productId,
                  itm.quantityGrams,
                  itm.ratePerKgCents,
                  lineTotal,
                ]
              );

              await client.query(
                `
                INSERT INTO stock_movements (
                  id, product_id, movement_type, quantity_grams, unit_cost_cents,
                  reference_doc_type, reference_doc_id, reference_doc_no, notes, created_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
              `,
                [
                  generateUUID(),
                  itm.productId,
                  MovementType.PURCHASE,
                  itm.quantityGrams,
                  itm.ratePerKgCents,
                  DocumentType.PURCHASE,
                  payload.purchaseId || op.entityId,
                  payload.docNumber,
                  `Purchase ${payload.docNumber}`,
                ]
              );
            }
          }
        } else if (op.operationType === OperationType.UPDATE_PURCHASE) {
          await client.query(
            `
            UPDATE purchases
            SET supplier_voucher_no = $1, purchase_date = $2, notes = $3,
                total_amount_cents = $4, remaining_amount_cents = $5, payment_status = $6,
                updated_at = NOW()
            WHERE id = $7
          `,
            [
              payload.supplierVoucherNo || null,
              payload.purchaseDate,
              payload.notes || null,
              payload.totalAmountCents,
              payload.remainingAmountCents,
              payload.paymentStatus,
              payload.purchaseId || op.entityId,
            ]
          );

          await client.query(`DELETE FROM purchase_items WHERE purchase_id = $1`, [payload.purchaseId || op.entityId]);
          await client.query(`DELETE FROM stock_movements WHERE reference_doc_type = 'PURCHASE' AND reference_doc_id = $1`, [payload.purchaseId || op.entityId]);

          if (payload.items && Array.isArray(payload.items)) {
            for (const itm of payload.items) {
              const lineTotal = Math.round((itm.quantityGrams * itm.ratePerKgCents) / 1000);
              await client.query(
                `
                INSERT INTO purchase_items (id, purchase_id, product_id, quantity_grams, rate_per_kg_cents, line_total_cents)
                VALUES ($1, $2, $3, $4, $5, $6)
              `,
                [
                  generateUUID(),
                  payload.purchaseId || op.entityId,
                  itm.productId,
                  itm.quantityGrams,
                  itm.ratePerKgCents,
                  lineTotal,
                ]
              );

              await client.query(
                `
                INSERT INTO stock_movements (
                  id, product_id, movement_type, quantity_grams, unit_cost_cents,
                  reference_doc_type, reference_doc_id, reference_doc_no, notes, created_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
              `,
                [
                  generateUUID(),
                  itm.productId,
                  MovementType.PURCHASE,
                  itm.quantityGrams,
                  itm.ratePerKgCents,
                  DocumentType.PURCHASE,
                  payload.purchaseId || op.entityId,
                  payload.docNumber,
                  `Purchase ${payload.docNumber} (revised)`,
                ]
              );
            }
          }
        } else if (op.operationType === OperationType.CANCEL_PURCHASE) {
          await client.query(
            `UPDATE purchases SET is_cancelled = TRUE, updated_at = NOW() WHERE id = $1`,
            [payload.purchaseId || op.entityId]
          );
        } else if (op.operationType === OperationType.RECORD_VENDOR_PAYMENT) {
          await client.query(
            `
            INSERT INTO vendor_payments (
              id, doc_number, vendor_id, payment_date, amount_cents,
              payment_method, reference_no, notes, created_by_user_id, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            ON CONFLICT (id) DO NOTHING
          `,
            [
              payload.paymentId || op.entityId,
              payload.docNumber,
              payload.vendorId,
              payload.paymentDate,
              payload.amountCents,
              payload.paymentMethod || 'CASH',
              payload.referenceNo || null,
              payload.notes || null,
              payload.userId,
            ]
          );
          if (payload.allocations && Array.isArray(payload.allocations)) {
            for (const alloc of payload.allocations) {
              await client.query(
                `
                INSERT INTO vendor_payment_allocations (id, payment_id, purchase_id, allocated_amount_cents)
                VALUES ($1, $2, $3, $4)
              `,
                [generateUUID(), payload.paymentId || op.entityId, alloc.purchaseId, alloc.allocatedAmountCents]
              );
              await client.query(
                `
                UPDATE purchases
                SET paid_amount_cents = paid_amount_cents + $1,
                    remaining_amount_cents = GREATEST(0, remaining_amount_cents - $1),
                    payment_status = CASE WHEN remaining_amount_cents - $1 <= 0 THEN 'PAID' ELSE 'PARTIALLY_PAID' END,
                    updated_at = NOW()
                WHERE id = $2
              `,
                [alloc.allocatedAmountCents, alloc.purchaseId]
              );
            }
          }
        } else if (op.operationType === OperationType.CREATE_SALE) {
          // Central stock availability check
          for (const itm of payload.items || []) {
            const stockRes = await client.query(
              `SELECT COALESCE(SUM(quantity_grams), 0) as current_stock FROM stock_movements WHERE product_id = $1`,
              [itm.productId]
            );
            const currentGrams = Number(stockRes.rows[0]?.current_stock ?? 0);
            if (currentGrams < itm.quantityGrams) {
              // Stock conflict detected!
              await client.query('ROLLBACK');
              results.push({
                operationId: op.operationId,
                status: 'CONFLICT',
                reason: `Central stock insufficient for product ${itm.productId}: available ${currentGrams}g, requested ${itm.quantityGrams}g`,
              });
              client.release();
              continue;
            }
          }

          await client.query(
            `
            INSERT INTO sales (
              id, doc_number, sale_date, customer_id, subtotal_cents,
              total_expense_cents, total_amount_cents, received_amount_cents,
              remaining_amount_cents, payment_status, payment_method, notes,
              created_by_user_id, is_cancelled, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, FALSE, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `,
            [
              payload.saleId || op.entityId,
              payload.docNumber,
              payload.saleDate,
              payload.customerId,
              payload.subtotalCents,
              payload.totalExpenseCents || 0,
              payload.totalAmountCents,
              payload.receivedAmountCents || 0,
              payload.remainingAmountCents,
              payload.paymentStatus,
              payload.paymentMethod || null,
              payload.notes || null,
              payload.userId || payload.createdByUserId,
            ]
          );

          if (payload.items && Array.isArray(payload.items)) {
            for (const itm of payload.items) {
              const lineTotal = Math.round((itm.quantityGrams * itm.ratePerKgCents) / 1000);
              await client.query(
                `
                INSERT INTO sale_items (id, sale_id, product_id, quantity_grams, rate_per_kg_cents, line_total_cents)
                VALUES ($1, $2, $3, $4, $5, $6)
              `,
                [
                  generateUUID(),
                  payload.saleId || op.entityId,
                  itm.productId,
                  itm.quantityGrams,
                  itm.ratePerKgCents,
                  lineTotal,
                ]
              );

              await client.query(
                `
                INSERT INTO stock_movements (
                  id, product_id, movement_type, quantity_grams, unit_cost_cents,
                  reference_doc_type, reference_doc_id, reference_doc_no, notes, created_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
              `,
                [
                  generateUUID(),
                  itm.productId,
                  MovementType.SALE,
                  -itm.quantityGrams,
                  itm.ratePerKgCents,
                  DocumentType.SALE,
                  payload.saleId || op.entityId,
                  payload.docNumber,
                  `Sale ${payload.docNumber}`,
                ]
              );
            }
          }
        } else if (op.operationType === OperationType.RECORD_CUSTOMER_RECEIPT) {
          await client.query(
            `
            INSERT INTO customer_receipts (
              id, doc_number, customer_id, receipt_date, amount_cents,
              payment_method, reference_no, notes, created_by_user_id, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            ON CONFLICT (id) DO NOTHING
          `,
            [
              payload.receiptId || op.entityId,
              payload.docNumber,
              payload.customerId,
              payload.receiptDate,
              payload.amountCents,
              payload.paymentMethod || 'CASH',
              payload.referenceNo || null,
              payload.notes || null,
              payload.userId,
            ]
          );
          if (payload.allocations && Array.isArray(payload.allocations)) {
            for (const alloc of payload.allocations) {
              await client.query(
                `
                INSERT INTO customer_receipt_allocations (id, receipt_id, sale_id, allocated_amount_cents)
                VALUES ($1, $2, $3, $4)
              `,
                [generateUUID(), payload.receiptId || op.entityId, alloc.saleId, alloc.allocatedAmountCents]
              );
              await client.query(
                `
                UPDATE sales
                SET received_amount_cents = received_amount_cents + $1,
                    remaining_amount_cents = GREATEST(0, remaining_amount_cents - $1),
                    payment_status = CASE WHEN remaining_amount_cents - $1 <= 0 THEN 'PAID' ELSE 'PARTIALLY_PAID' END,
                    updated_at = NOW()
                WHERE id = $2
              `,
                [alloc.allocatedAmountCents, alloc.saleId]
              );
            }
          }
        } else if (op.operationType === OperationType.CANCEL_SALE) {
          await client.query(
            `UPDATE sales SET is_cancelled = TRUE, updated_at = NOW() WHERE id = $1`,
            [payload.saleId || op.entityId]
          );
        }

        // Insert into server_change_log
        const logRes = await client.query(
          `
          INSERT INTO server_change_log (
            entity_type, entity_id, operation_type, payload,
            visibility_role, origin_device_id, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
          RETURNING revision
        `,
          [op.entityType, op.entityId, op.operationType, payload, visibilityRole, deviceId]
        );

        const rev = Number(logRes.rows[0].revision);

        // Record processed operation
        await client.query(
          `
          INSERT INTO processed_operations (
            id, operation_id, device_id, operation_type, entity_type,
            entity_id, applied_at, result_status
          ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), 'ACCEPTED')
        `,
          [generateUUID(), op.operationId, deviceId, op.operationType, op.entityType, op.entityId]
        );

        await client.query('COMMIT');

        results.push({
          operationId: op.operationId,
          status: 'ACCEPTED',
          revision: rev,
        });
      } catch (err: any) {
        await client.query('ROLLBACK');
        results.push({
          operationId: op.operationId,
          status: 'REJECTED',
          reason: err.message || 'Server database error',
        });
      } finally {
        client.release();
      }
    }

    return results;
  }

  async pullChanges(
    deviceId: string,
    lastRevision: number,
    userRole: UserRole,
    limit = 100
  ): Promise<PullChangesResult> {
    let sql = `
      SELECT revision, entity_type, entity_id, operation_type, payload, origin_device_id, created_at
      FROM server_change_log
      WHERE revision > $1
    `;
    const params: any[] = [lastRevision];

    // Role filtering: EMPLOYEE only receives EMPLOYEE visible entities
    if (userRole === UserRole.EMPLOYEE) {
      sql += ` AND visibility_role = 'EMPLOYEE'`;
    }

    sql += ` ORDER BY revision ASC LIMIT $2`;
    params.push(limit + 1);

    const res = await this.pool.query(sql, params);
    const hasMore = res.rows.length > limit;
    const rows = hasMore ? res.rows.slice(0, limit) : res.rows;

    const changes = rows.map((r) => ({
      revision: Number(r.revision),
      entityType: String(r.entity_type),
      entityId: String(r.entity_id),
      operationType: String(r.operation_type),
      payload: r.payload,
      originDeviceId: String(r.origin_device_id),
      createdAt: new Date(r.created_at).toISOString(),
    }));

    const highestRevision = changes.length > 0 ? changes[changes.length - 1].revision : lastRevision;

    return {
      changes,
      highestRevision,
      hasMore,
    };
  }
}
