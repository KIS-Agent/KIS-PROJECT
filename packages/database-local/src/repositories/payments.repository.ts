import { Client } from '@libsql/client';
import {
  generateUUID,
  formatDocumentNumber,
  VendorPayment,
  VendorPaymentInput,
  PaymentStatus,
  SyncStatus,
  OperationType,
} from '@inventory/shared';

export class PaymentsRepository {
  constructor(private client: Client) {}

  async getNextDocumentNumber(deviceCode: string): Promise<string> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) as count FROM vendor_payments WHERE doc_number LIKE ?`,
      args: [`PAY-${deviceCode}-%`],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return formatDocumentNumber('PAY', deviceCode, count + 1);
  }

  async recordPayment(
    input: VendorPaymentInput,
    userId: string,
    deviceCode: string
  ): Promise<VendorPayment> {
    const paymentId = generateUUID();
    const docNumber = await this.getNextDocumentNumber(deviceCode);
    const now = new Date().toISOString();

    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Insert Vendor Payment
    batch.push({
      sql: `
        INSERT INTO vendor_payments (
          id, doc_number, vendor_id, payment_date, amount_cents,
          payment_method, reference_no, notes, created_by_user_id,
          sync_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
      `,
      args: [
        paymentId,
        docNumber,
        input.vendorId,
        input.paymentDate,
        input.amountCents,
        input.paymentMethod,
        input.referenceNo || null,
        input.notes || null,
        userId,
        now,
      ],
    });

    // 2. Insert Allocations and update Purchases
    if (input.allocations && input.allocations.length > 0) {
      for (const alloc of input.allocations) {
        batch.push({
          sql: `
            INSERT INTO vendor_payment_allocations (id, payment_id, purchase_id, allocated_amount_cents)
            VALUES (?, ?, ?, ?)
          `,
          args: [generateUUID(), paymentId, alloc.purchaseId, alloc.allocatedAmountCents],
        });

        // Update purchase paid amount
        const purchRes = await this.client.execute({
          sql: `SELECT total_amount_cents, paid_amount_cents FROM purchases WHERE id = ?`,
          args: [alloc.purchaseId],
        });

        const pRow = purchRes.rows[0];
        if (pRow) {
          const tot = Number(pRow.total_amount_cents);
          const currentPaid = Number(pRow.paid_amount_cents);
          const newPaid = currentPaid + alloc.allocatedAmountCents;
          const newRemaining = Math.max(0, tot - newPaid);
          const newStatus = newPaid >= tot ? PaymentStatus.PAID : PaymentStatus.PARTIALLY_PAID;

          batch.push({
            sql: `
              UPDATE purchases SET
                paid_amount_cents = ?,
                remaining_amount_cents = ?,
                payment_status = ?,
                updated_at = ?
              WHERE id = ?
            `,
            args: [newPaid, newRemaining, newStatus, now, alloc.purchaseId],
          });
        }
      }
    }

    // 3. Record Cash Ledger Entry (Cash Out)
    const lastLedgerRes = await this.client.execute(`SELECT running_balance_cents FROM cash_ledger ORDER BY created_at DESC LIMIT 1`);
    const currentBal = Number(lastLedgerRes.rows[0]?.running_balance_cents ?? 0);
    const newBal = currentBal - input.amountCents;

    batch.push({
      sql: `
        INSERT INTO cash_ledger (
          id, entry_date, direction, amount_cents, payment_method,
          reference_type, reference_id, reference_doc_no, description,
          running_balance_cents, created_at
        ) VALUES (?, ?, 'OUT', ?, ?, 'VENDOR_PAYMENT', ?, ?, ?, ?, ?)
      `,
      args: [
        generateUUID(),
        input.paymentDate,
        input.amountCents,
        input.paymentMethod,
        paymentId,
        docNumber,
        `Vendor Payment ${docNumber} (${input.referenceNo || 'Direct'})`,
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
        ) VALUES (?, ?, ?, ?, 'vendor_payment', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        OperationType.RECORD_VENDOR_PAYMENT,
        paymentId,
        JSON.stringify({
          paymentId,
          docNumber,
          vendorId: input.vendorId,
          paymentDate: input.paymentDate,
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
    return (await this.getPaymentById(paymentId))!;
  }

  async getPaymentById(id: string): Promise<VendorPayment | null> {
    const res = await this.client.execute({
      sql: `
        SELECT vp.*, parties.name as vendor_name
        FROM vendor_payments vp
        LEFT JOIN parties ON vp.vendor_id = parties.id
        WHERE vp.id = ?
      `,
      args: [id],
    });

    const row = res.rows[0];
    if (!row) return null;

    const allocsRes = await this.client.execute({
      sql: `
        SELECT vpa.*, p.doc_number as purchase_doc_no
        FROM vendor_payment_allocations vpa
        LEFT JOIN purchases p ON vpa.purchase_id = p.id
        WHERE vpa.payment_id = ?
      `,
      args: [id],
    });

    return {
      id: String(row.id),
      docNumber: String(row.doc_number),
      vendorId: String(row.vendor_id),
      vendorName: row.vendor_name ? String(row.vendor_name) : undefined,
      paymentDate: String(row.payment_date),
      amountCents: Number(row.amount_cents),
      paymentMethod: row.payment_method as any,
      referenceNo: row.reference_no ? String(row.reference_no) : undefined,
      notes: row.notes ? String(row.notes) : undefined,
      createdByUserId: String(row.created_by_user_id),
      syncStatus: row.sync_status as SyncStatus,
      createdAt: String(row.created_at),
      allocations: allocsRes.rows.map((a) => ({
        id: String(a.id),
        paymentId: String(a.payment_id),
        purchaseId: String(a.purchase_id),
        purchaseDocNo: a.purchase_doc_no ? String(a.purchase_doc_no) : undefined,
        allocatedAmountCents: Number(a.allocated_amount_cents),
      })),
    };
  }

  async listPayments(options?: {
    vendorId?: string;
    startDate?: string;
    endDate?: string;
    paymentMethod?: string;
  }): Promise<VendorPayment[]> {
    let sql = `
      SELECT vp.*, parties.name as vendor_name
      FROM vendor_payments vp
      LEFT JOIN parties ON vp.vendor_id = parties.id
      WHERE 1=1
    `;
    const args: any[] = [];

    if (options?.vendorId) {
      sql += ` AND vp.vendor_id = ?`;
      args.push(options.vendorId);
    }
    if (options?.startDate) {
      sql += ` AND vp.payment_date >= ?`;
      args.push(options.startDate);
    }
    if (options?.endDate) {
      sql += ` AND vp.payment_date <= ?`;
      args.push(options.endDate);
    }
    if (options?.paymentMethod) {
      sql += ` AND vp.payment_method = ?`;
      args.push(options.paymentMethod);
    }

    sql += ` ORDER BY vp.payment_date DESC, vp.created_at DESC`;

    const res = await this.client.execute({ sql, args });

    return res.rows.map((row) => ({
      id: String(row.id),
      docNumber: String(row.doc_number),
      vendorId: String(row.vendor_id),
      vendorName: row.vendor_name ? String(row.vendor_name) : undefined,
      paymentDate: String(row.payment_date),
      amountCents: Number(row.amount_cents),
      paymentMethod: row.payment_method as any,
      referenceNo: row.reference_no ? String(row.reference_no) : undefined,
      notes: row.notes ? String(row.notes) : undefined,
      createdByUserId: String(row.created_by_user_id),
      syncStatus: row.sync_status as SyncStatus,
      createdAt: String(row.created_at),
    }));
  }
}
