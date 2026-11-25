import { Client } from '@libsql/client';
import {
  generateUUID,
  formatDocumentNumber,
  CustomerReceipt,
  CustomerReceiptInput,
  PaymentMethod,
  PaymentStatus,
  SyncStatus,
  OperationType,
} from '@inventory/shared';

export class ReceiptsRepository {
  constructor(private client: Client) {}

  async getNextDocumentNumber(deviceCode: string): Promise<string> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) as count FROM customer_receipts WHERE doc_number LIKE ?`,
      args: [`REC-${deviceCode}-%`],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return formatDocumentNumber('REC', deviceCode, count + 1);
  }

  async recordReceipt(
    input: CustomerReceiptInput,
    userId: string,
    deviceCode: string
  ): Promise<CustomerReceipt> {
    const receiptId = generateUUID();
    const docNumber = await this.getNextDocumentNumber(deviceCode);
    const now = new Date().toISOString();

    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Insert Customer Receipt
    batch.push({
      sql: `
        INSERT INTO customer_receipts (
          id, doc_number, customer_id, receipt_date, amount_cents,
          payment_method, reference_no, notes, created_by_user_id,
          sync_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
      `,
      args: [
        receiptId,
        docNumber,
        input.customerId,
        input.receiptDate,
        input.amountCents,
        input.paymentMethod,
        input.referenceNo || null,
        input.notes || null,
        userId,
        now,
      ],
    });

    // 2. Insert Allocations and update Sales
    if (input.allocations && input.allocations.length > 0) {
      for (const alloc of input.allocations) {
        batch.push({
          sql: `
            INSERT INTO customer_receipt_allocations (id, receipt_id, sale_id, allocated_amount_cents)
            VALUES (?, ?, ?, ?)
          `,
          args: [generateUUID(), receiptId, alloc.saleId, alloc.allocatedAmountCents],
        });

        // Fetch sale to update received & remaining amounts
        const saleRes = await this.client.execute({
          sql: `SELECT total_amount_cents, received_amount_cents FROM sales WHERE id = ?`,
          args: [alloc.saleId],
        });

        const sRow = saleRes.rows[0];
        if (sRow) {
          const tot = Number(sRow.total_amount_cents);
          const currentRec = Number(sRow.received_amount_cents);
          const newRec = currentRec + alloc.allocatedAmountCents;
          const newRemaining = Math.max(0, tot - newRec);
          const newStatus = newRec >= tot ? PaymentStatus.PAID : PaymentStatus.PARTIALLY_PAID;

          batch.push({
            sql: `
              UPDATE sales SET
                received_amount_cents = ?,
                remaining_amount_cents = ?,
                payment_status = ?,
                updated_at = ?
              WHERE id = ?
            `,
            args: [newRec, newRemaining, newStatus, now, alloc.saleId],
          });
        }
      }
    }

    // 3. Record Cash Ledger Entry (Cash In)
    const lastLedgerRes = await this.client.execute(`SELECT running_balance_cents FROM cash_ledger ORDER BY created_at DESC LIMIT 1`);
    const currentBal = Number(lastLedgerRes.rows[0]?.running_balance_cents ?? 0);
    const newBal = currentBal + input.amountCents;

    batch.push({
      sql: `
        INSERT INTO cash_ledger (
          id, entry_date, direction, amount_cents, payment_method,
          reference_type, reference_id, reference_doc_no, description,
          running_balance_cents, created_at
        ) VALUES (?, ?, 'IN', ?, ?, 'CUSTOMER_RECEIPT', ?, ?, ?, ?, ?)
      `,
      args: [
        generateUUID(),
        input.receiptDate,
        input.amountCents,
        input.paymentMethod,
        receiptId,
        docNumber,
        `Customer Receipt ${docNumber} (${input.referenceNo || 'Direct'})`,
        newBal,
        now,
      ],
    });

    // 4. Outbox Operation
    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, ?, 'customer_receipt', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        OperationType.RECORD_CUSTOMER_RECEIPT,
        receiptId,
        JSON.stringify({
          receiptId,
          docNumber,
          customerId: input.customerId,
          receiptDate: input.receiptDate,
          amountCents: input.amountCents,
          paymentMethod: input.paymentMethod,
          referenceNo: input.referenceNo,
          notes: input.notes,
          allocations: input.allocations,
          userId,
        }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');
    return (await this.getReceiptById(receiptId))!;
  }

  async getReceiptById(id: string): Promise<CustomerReceipt | null> {
    const res = await this.client.execute({
      sql: `
        SELECT cr.*, parties.name as customer_name
        FROM customer_receipts cr
        LEFT JOIN parties ON cr.customer_id = parties.id
        WHERE cr.id = ?
      `,
      args: [id],
    });

    const row = res.rows[0];
    if (!row) return null;

    const allocsRes = await this.client.execute({
      sql: `
        SELECT cra.*, s.doc_number as sale_doc_no
        FROM customer_receipt_allocations cra
        LEFT JOIN sales s ON cra.sale_id = s.id
        WHERE cra.receipt_id = ?
      `,
      args: [id],
    });

    return {
      id: String(row.id),
      docNumber: String(row.doc_number),
      customerId: String(row.customer_id),
      customerName: row.customer_name ? String(row.customer_name) : undefined,
      receiptDate: String(row.receipt_date),
      amountCents: Number(row.amount_cents),
      paymentMethod: row.payment_method as any,
      referenceNo: row.reference_no ? String(row.reference_no) : undefined,
      notes: row.notes ? String(row.notes) : undefined,
      createdByUserId: String(row.created_by_user_id),
      syncStatus: row.sync_status as SyncStatus,
      createdAt: String(row.created_at),
      allocations: allocsRes.rows.map((a) => ({
        id: String(a.id),
        receiptId: String(a.receipt_id),
        saleId: String(a.sale_id),
        saleDocNo: a.sale_doc_no ? String(a.sale_doc_no) : undefined,
        allocatedAmountCents: Number(a.allocated_amount_cents),
      })),
    };
  }

  async listReceipts(options?: {
    customerId?: string;
    startDate?: string;
    endDate?: string;
    paymentMethod?: string;
  }): Promise<CustomerReceipt[]> {
    let sql = `
      SELECT cr.*, parties.name as customer_name
      FROM customer_receipts cr
      LEFT JOIN parties ON cr.customer_id = parties.id
      WHERE 1=1
    `;
    const args: any[] = [];

    if (options?.customerId) {
      sql += ` AND cr.customer_id = ?`;
      args.push(options.customerId);
    }
    if (options?.startDate) {
      sql += ` AND cr.receipt_date >= ?`;
      args.push(options.startDate);
    }
    if (options?.endDate) {
      sql += ` AND cr.receipt_date <= ?`;
      args.push(options.endDate);
    }
    if (options?.paymentMethod) {
      sql += ` AND cr.payment_method = ?`;
      args.push(options.paymentMethod);
    }

    sql += ` ORDER BY cr.receipt_date DESC, cr.created_at DESC`;

    const res = await this.client.execute({ sql, args });

    return res.rows.map((row) => ({
      id: String(row.id),
      docNumber: String(row.doc_number),
      customerId: String(row.customer_id),
      customerName: row.customer_name ? String(row.customer_name) : undefined,
      receiptDate: String(row.receipt_date),
      amountCents: Number(row.amount_cents),
      paymentMethod: row.payment_method as any,
      referenceNo: row.reference_no ? String(row.reference_no) : undefined,
      notes: row.notes ? String(row.notes) : undefined,
      createdByUserId: String(row.created_by_user_id),
      syncStatus: row.sync_status as SyncStatus,
      createdAt: String(row.created_at),
    }));
  }

  async deleteReceipt(receiptId: string, userId: string, deviceCode: string): Promise<boolean> {
    const receipt = await this.getReceiptById(receiptId);
    if (!receipt) {
      throw new Error('Customer receipt not found.');
    }

    const now = new Date().toISOString();
    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Revert allocations on sales
    if (receipt.allocations && receipt.allocations.length > 0) {
      for (const alloc of receipt.allocations) {
        const saleRes = await this.client.execute({
          sql: `SELECT total_amount_cents, received_amount_cents FROM sales WHERE id = ?`,
          args: [alloc.saleId],
        });
        const sRow = saleRes.rows[0];
        if (sRow) {
          const tot = Number(sRow.total_amount_cents);
          const currentRec = Number(sRow.received_amount_cents);
          const newRec = Math.max(0, currentRec - alloc.allocatedAmountCents);
          const newRemaining = Math.max(0, tot - newRec);
          const newStatus =
            newRec <= 0 ? PaymentStatus.UNPAID : newRec >= tot ? PaymentStatus.PAID : PaymentStatus.PARTIALLY_PAID;

          batch.push({
            sql: `
              UPDATE sales SET
                received_amount_cents = ?,
                remaining_amount_cents = ?,
                payment_status = ?,
                updated_at = ?
              WHERE id = ?
            `,
            args: [newRec, newRemaining, newStatus, now, alloc.saleId],
          });
        }
      }
    }

    // 2. Delete allocations
    batch.push({
      sql: `DELETE FROM customer_receipt_allocations WHERE receipt_id = ?`,
      args: [receiptId],
    });

    // 3. Delete cash ledger entry
    batch.push({
      sql: `DELETE FROM cash_ledger WHERE reference_type = 'CUSTOMER_RECEIPT' AND reference_id = ?`,
      args: [receiptId],
    });

    // 4. Delete the receipt
    batch.push({
      sql: `DELETE FROM customer_receipts WHERE id = ?`,
      args: [receiptId],
    });

    // 5. Outbox Operation
    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, 'DELETE_CUSTOMER_RECEIPT', 'customer_receipt', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        receiptId,
        JSON.stringify({ receiptId, docNumber: receipt.docNumber, userId }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');
    return true;
  }

  async updateReceipt(
    receiptId: string,
    input: {
      receiptDate: string;
      paymentMethod: PaymentMethod;
      referenceNo?: string;
      notes?: string;
      amountCents?: number;
      allocations?: Array<{ saleId: string; allocatedAmountCents: number }>;
    },
    userId: string,
    deviceCode: string
  ): Promise<CustomerReceipt> {
    const existing = await this.getReceiptById(receiptId);
    if (!existing) {
      throw new Error('Customer receipt not found.');
    }

    const now = new Date().toISOString();
    const batch: Array<{ sql: string; args: any[] }> = [];

    const newAmountCents = input.amountCents !== undefined ? input.amountCents : existing.amountCents;

    // Handle allocation changes if provided
    if (input.allocations !== undefined) {
      const saleDeltas = new Map<string, number>();

      for (const a of existing.allocations || []) {
        saleDeltas.set(a.saleId, (saleDeltas.get(a.saleId) || 0) - a.allocatedAmountCents);
      }
      for (const a of input.allocations) {
        saleDeltas.set(a.saleId, (saleDeltas.get(a.saleId) || 0) + a.allocatedAmountCents);
      }

      for (const [saleId, delta] of saleDeltas.entries()) {
        if (delta === 0) continue;
        const sRes = await this.client.execute({
          sql: `SELECT total_amount_cents, received_amount_cents FROM sales WHERE id = ?`,
          args: [saleId],
        });
        if (sRes.rows[0]) {
          const tot = Number(sRes.rows[0].total_amount_cents);
          const currRec = Number(sRes.rows[0].received_amount_cents);
          const newRec = Math.max(0, currRec + delta);
          const newRemaining = Math.max(0, tot - newRec);
          const newStatus =
            newRec <= 0 ? PaymentStatus.UNPAID : newRec >= tot ? PaymentStatus.PAID : PaymentStatus.PARTIALLY_PAID;

          batch.push({
            sql: `
              UPDATE sales SET
                received_amount_cents = ?,
                remaining_amount_cents = ?,
                payment_status = ?,
                updated_at = ?
              WHERE id = ?
            `,
            args: [newRec, newRemaining, newStatus, now, saleId],
          });
        }
      }

      // Delete old allocations and insert new ones
      batch.push({
        sql: `DELETE FROM customer_receipt_allocations WHERE receipt_id = ?`,
        args: [receiptId],
      });

      for (const alloc of input.allocations) {
        batch.push({
          sql: `
            INSERT INTO customer_receipt_allocations (id, receipt_id, sale_id, allocated_amount_cents)
            VALUES (?, ?, ?, ?)
          `,
          args: [generateUUID(), receiptId, alloc.saleId, alloc.allocatedAmountCents],
        });
      }
    }

    // Update Cash Ledger Entry
    batch.push({
      sql: `
        UPDATE cash_ledger SET
          entry_date = ?,
          amount_cents = ?,
          payment_method = ?,
          description = ?
        WHERE reference_type = 'CUSTOMER_RECEIPT' AND reference_id = ?
      `,
      args: [
        input.receiptDate,
        newAmountCents,
        input.paymentMethod,
        `Customer Receipt ${existing.docNumber} (${input.referenceNo || 'Direct'})`,
        receiptId,
      ],
    });

    // Update Customer Receipt
    batch.push({
      sql: `
        UPDATE customer_receipts SET
          receipt_date = ?,
          amount_cents = ?,
          payment_method = ?,
          reference_no = ?,
          notes = ?,
          sync_status = 'PENDING'
        WHERE id = ?
      `,
      args: [
        input.receiptDate,
        newAmountCents,
        input.paymentMethod,
        input.referenceNo || null,
        input.notes || null,
        receiptId,
      ],
    });

    // Sync outbox
    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, 'UPDATE_CUSTOMER_RECEIPT', 'customer_receipt', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        receiptId,
        JSON.stringify({
          receiptId,
          docNumber: existing.docNumber,
          receiptDate: input.receiptDate,
          amountCents: newAmountCents,
          paymentMethod: input.paymentMethod,
          referenceNo: input.referenceNo,
          notes: input.notes,
          allocations: input.allocations,
          userId,
        }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');
    return (await this.getReceiptById(receiptId))!;
  }
}
