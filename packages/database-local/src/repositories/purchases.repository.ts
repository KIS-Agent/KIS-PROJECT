import { Client } from '@libsql/client';
import {
  generateUUID,
  formatDocumentNumber,
  CreatePurchaseInput,
  Purchase,
  PaymentStatus,
  SyncStatus,
  OperationType,
  DocumentType,
  MovementType,
  PaymentMethod,
} from '@inventory/shared';
import { calculatePurchaseTotals } from '@inventory/business-rules';

export class PurchasesRepository {
  constructor(private client: Client) {}

  async getNextDocumentNumber(deviceCode: string): Promise<string> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) as count FROM purchases WHERE doc_number LIKE ?`,
      args: [`PUR-${deviceCode}-%`],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return formatDocumentNumber('PUR', deviceCode, count + 1);
  }

  async getNextPaymentDocNumber(deviceCode: string): Promise<string> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) as count FROM vendor_payments WHERE doc_number LIKE ?`,
      args: [`PAY-${deviceCode}-%`],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return formatDocumentNumber('PAY', deviceCode, count + 1);
  }

  async createPurchase(
    input: CreatePurchaseInput,
    userId: string,
    deviceCode: string,
    canMakePayment = true
  ): Promise<Purchase> {
    const purchaseId = generateUUID();
    const docNumber = await this.getNextDocumentNumber(deviceCode);
    const now = new Date().toISOString();

    const initialPaid = canMakePayment ? (input.initialPaymentCents || 0) : 0;
    const totals = calculatePurchaseTotals(input.items, initialPaid);

    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Insert Purchase
    batch.push({
      sql: `
        INSERT INTO purchases (
          id, doc_number, supplier_voucher_no, purchase_date, vendor_id,
          total_amount_cents, paid_amount_cents, remaining_amount_cents,
          payment_status, payment_method, notes, created_by_user_id,
          is_cancelled, sync_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', ?, ?)
      `,
      args: [
        purchaseId,
        docNumber,
        input.supplierVoucherNo || null,
        input.purchaseDate,
        input.vendorId,
        totals.totalAmountCents,
        totals.paidAmountCents,
        totals.remainingAmountCents,
        totals.paymentStatus,
        input.paymentMethod || null,
        input.notes || null,
        userId,
        now,
        now,
      ],
    });

    // 2. Insert Line Items & Stock Movements
    for (const item of totals.lines) {
      const itemId = generateUUID();
      const inputItem = input.items.find(
        (i) => i.quantityGrams === item.quantityGrams && i.ratePerKgCents === item.ratePerKgCents
      ) || input.items[0];

      batch.push({
        sql: `
          INSERT INTO purchase_items (id, purchase_id, product_id, quantity_grams, rate_per_kg_cents, line_total_cents)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        args: [
          itemId,
          purchaseId,
          inputItem.productId,
          item.quantityGrams,
          item.ratePerKgCents,
          item.lineTotalCents,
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
          inputItem.productId,
          MovementType.PURCHASE,
          item.quantityGrams,
          item.ratePerKgCents,
          DocumentType.PURCHASE,
          purchaseId,
          docNumber,
          `Purchase ${docNumber}`,
          now,
        ],
      });
    }

    // 3. Handle Initial Payment (if authorized and paid > 0)
    let paymentDocNo: string | undefined;
    if (initialPaid > 0) {
      const paymentId = generateUUID();
      paymentDocNo = await this.getNextPaymentDocNumber(deviceCode);
      const method = input.paymentMethod || PaymentMethod.CASH;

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
          paymentDocNo,
          input.vendorId,
          input.purchaseDate,
          initialPaid,
          method,
          input.supplierVoucherNo || null,
          `Initial payment for ${docNumber}`,
          userId,
          now,
        ],
      });

      batch.push({
        sql: `
          INSERT INTO vendor_payment_allocations (id, payment_id, purchase_id, allocated_amount_cents)
          VALUES (?, ?, ?, ?)
        `,
        args: [generateUUID(), paymentId, purchaseId, initialPaid],
      });

      // Cash Ledger Entry
      const lastLedgerRes = await this.client.execute(`SELECT running_balance_cents FROM cash_ledger ORDER BY created_at DESC LIMIT 1`);
      const currentBal = Number(lastLedgerRes.rows[0]?.running_balance_cents ?? 0);
      const newBal = currentBal - initialPaid;

      batch.push({
        sql: `
          INSERT INTO cash_ledger (
            id, entry_date, direction, amount_cents, payment_method,
            reference_type, reference_id, reference_doc_no, description,
            running_balance_cents, created_at
          ) VALUES (?, ?, 'OUT', ?, ?, 'PURCHASE_INITIAL_PAYMENT', ?, ?, ?, ?, ?)
        `,
        args: [
          generateUUID(),
          input.purchaseDate,
          initialPaid,
          method,
          paymentId,
          paymentDocNo,
          `Initial payment for purchase ${docNumber}`,
          newBal,
          now,
        ],
      });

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
            docNumber: paymentDocNo,
            vendorId: input.vendorId,
            paymentDate: input.purchaseDate,
            amountCents: initialPaid,
            paymentMethod: method,
            allocations: [{ purchaseId, allocatedAmountCents: initialPaid }],
            userId,
          }),
          now,
        ],
      });
    }

    // 4. Record Purchase Outbox Operation
    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, ?, 'purchase', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        OperationType.CREATE_PURCHASE,
        purchaseId,
        JSON.stringify({
          purchaseId,
          docNumber,
          supplierVoucherNo: input.supplierVoucherNo,
          purchaseDate: input.purchaseDate,
          vendorId: input.vendorId,
          items: input.items,
          totalAmountCents: totals.totalAmountCents,
          paidAmountCents: initialPaid,
          remainingAmountCents: totals.remainingAmountCents,
          paymentStatus: totals.paymentStatus,
          paymentMethod: input.paymentMethod,
          notes: input.notes,
          userId,
        }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');

    return (await this.getPurchaseById(purchaseId))!;
  }

  async getPurchaseById(id: string): Promise<Purchase | null> {
    const res = await this.client.execute({
      sql: `
        SELECT p.*, parties.name as vendor_name
        FROM purchases p
        LEFT JOIN parties ON p.vendor_id = parties.id
        WHERE p.id = ?
      `,
      args: [id],
    });

    const row = res.rows[0];
    if (!row) return null;

    const itemsRes = await this.client.execute({
      sql: `
        SELECT pi.*, prod.name as product_name
        FROM purchase_items pi
        LEFT JOIN products prod ON pi.product_id = prod.id
        WHERE pi.purchase_id = ?
      `,
      args: [id],
    });

    return {
      id: String(row.id),
      docNumber: String(row.doc_number),
      supplierVoucherNo: row.supplier_voucher_no ? String(row.supplier_voucher_no) : undefined,
      purchaseDate: String(row.purchase_date),
      vendorId: String(row.vendor_id),
      vendorName: row.vendor_name ? String(row.vendor_name) : undefined,
      totalAmountCents: Number(row.total_amount_cents),
      paidAmountCents: Number(row.paid_amount_cents),
      remainingAmountCents: Number(row.remaining_amount_cents),
      paymentStatus: row.payment_status as PaymentStatus,
      paymentMethod: row.payment_method ? (row.payment_method as PaymentMethod) : undefined,
      notes: row.notes ? String(row.notes) : undefined,
      createdByUserId: String(row.created_by_user_id),
      isCancelled: Boolean(row.is_cancelled),
      syncStatus: row.sync_status as SyncStatus,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      items: itemsRes.rows.map((i) => ({
        id: String(i.id),
        purchaseId: String(i.purchase_id),
        productId: String(i.product_id),
        productName: i.product_name ? String(i.product_name) : undefined,
        quantityGrams: Number(i.quantity_grams),
        ratePerKgCents: Number(i.rate_per_kg_cents),
        lineTotalCents: Number(i.line_total_cents),
      })),
    };
  }

  async listPurchases(options?: {
    vendorId?: string;
    paymentStatus?: PaymentStatus;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<Purchase[]> {
    let sql = `
      SELECT p.*, parties.name as vendor_name
      FROM purchases p
      LEFT JOIN parties ON p.vendor_id = parties.id
      WHERE 1=1
    `;
    const args: any[] = [];

    if (options?.vendorId) {
      sql += ` AND p.vendor_id = ?`;
      args.push(options.vendorId);
    }
    if (options?.paymentStatus) {
      sql += ` AND p.payment_status = ?`;
      args.push(options.paymentStatus);
    }
    if (options?.startDate) {
      sql += ` AND p.purchase_date >= ?`;
      args.push(options.startDate);
    }
    if (options?.endDate) {
      sql += ` AND p.purchase_date <= ?`;
      args.push(options.endDate);
    }
    if (options?.search) {
      sql += ` AND (p.doc_number LIKE ? OR parties.name LIKE ? OR p.supplier_voucher_no LIKE ?)`;
      const s = `%${options.search}%`;
      args.push(s, s, s);
    }

    sql += ` ORDER BY p.purchase_date DESC, p.created_at DESC`;

    const res = await this.client.execute({ sql, args });

    return res.rows.map((row) => ({
      id: String(row.id),
      docNumber: String(row.doc_number),
      supplierVoucherNo: row.supplier_voucher_no ? String(row.supplier_voucher_no) : undefined,
      purchaseDate: String(row.purchase_date),
      vendorId: String(row.vendor_id),
      vendorName: row.vendor_name ? String(row.vendor_name) : undefined,
      totalAmountCents: Number(row.total_amount_cents),
      paidAmountCents: Number(row.paid_amount_cents),
      remainingAmountCents: Number(row.remaining_amount_cents),
      paymentStatus: row.payment_status as PaymentStatus,
      paymentMethod: row.payment_method ? (row.payment_method as PaymentMethod) : undefined,
      notes: row.notes ? String(row.notes) : undefined,
      createdByUserId: String(row.created_by_user_id),
      isCancelled: Boolean(row.is_cancelled),
      syncStatus: row.sync_status as SyncStatus,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
  }

  async cancelPurchase(purchaseId: string, userId: string, deviceCode: string): Promise<boolean> {
    const purchase = await this.getPurchaseById(purchaseId);
    if (!purchase || purchase.isCancelled) return false;

    const now = new Date().toISOString();
    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Mark cancelled
    batch.push({
      sql: `UPDATE purchases SET is_cancelled = 1, updated_at = ? WHERE id = ?`,
      args: [now, purchaseId],
    });

    // 2. Add reversing stock movements
    if (purchase.items) {
      for (const item of purchase.items) {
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
            MovementType.PURCHASE_RETURN,
            -item.quantityGrams,
            item.ratePerKgCents,
            DocumentType.PURCHASE,
            purchase.id,
            purchase.docNumber,
            `Cancellation of Purchase ${purchase.docNumber}`,
            now,
          ],
        });
      }
    }

    // 3. Write outbox operation
    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, ?, 'purchase', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        OperationType.CANCEL_PURCHASE,
        purchaseId,
        JSON.stringify({ purchaseId, docNumber: purchase.docNumber, userId, cancelledAt: now }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');
    return true;
  }
}
