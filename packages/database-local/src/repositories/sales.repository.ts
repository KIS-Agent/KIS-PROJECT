import { Client } from '@libsql/client';
import {
  generateUUID,
  formatDocumentNumber,
  CreateSaleInput,
  Sale,
  PaymentStatus,
  SyncStatus,
  OperationType,
  DocumentType,
  MovementType,
  PaymentMethod,
} from '@inventory/shared';
import { calculateSaleTotals } from '@inventory/business-rules';
import { ProductsRepository } from './products.repository.js';

export class SalesRepository {
  constructor(
    private client: Client,
    private productsRepo: ProductsRepository
  ) {}

  async getNextDocumentNumber(deviceCode: string): Promise<string> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) as count FROM sales WHERE doc_number LIKE ?`,
      args: [`SAL-${deviceCode}-%`],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return formatDocumentNumber('SAL', deviceCode, count + 1);
  }

  async getNextReceiptDocNumber(deviceCode: string): Promise<string> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) as count FROM customer_receipts WHERE doc_number LIKE ?`,
      args: [`REC-${deviceCode}-%`],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return formatDocumentNumber('REC', deviceCode, count + 1);
  }

  /**
   * Atomic creation of Sale voucher, line items, sale expenses, stock movements,
   * customer receivables, optional initial receipt & cashbook entry, and transactional outbox.
   */
  async createSale(
    input: CreateSaleInput,
    userId: string,
    deviceCode: string
  ): Promise<Sale> {
    const saleId = generateUUID();
    const docNumber = await this.getNextDocumentNumber(deviceCode);
    const now = new Date().toISOString();

    const totals = calculateSaleTotals(
      input.items,
      input.expenses || [],
      input.initialReceiptCents || 0
    );

    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Insert Sale record
    batch.push({
      sql: `
        INSERT INTO sales (
          id, doc_number, sale_date, customer_id, subtotal_cents,
          total_expense_cents, total_amount_cents, received_amount_cents,
          remaining_amount_cents, payment_status, payment_method, notes,
          created_by_user_id, is_cancelled, sync_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', ?, ?)
      `,
      args: [
        saleId,
        docNumber,
        input.saleDate,
        input.customerId,
        totals.subtotalCents,
        totals.totalExpenseCents,
        totals.totalAmountCents,
        totals.receivedAmountCents,
        totals.remainingAmountCents,
        totals.paymentStatus,
        input.paymentMethod || null,
        input.notes || null,
        userId,
        now,
        now,
      ],
    });

    // 2. Insert Sale Items & Stock Movements (reducing stock)
    for (const item of totals.lines) {
      const itemId = generateUUID();
      const inputItem = input.items.find(
        (i) => i.quantityGrams === item.quantityGrams && i.ratePerKgCents === item.ratePerKgCents
      ) || input.items[0];

      batch.push({
        sql: `
          INSERT INTO sale_items (id, sale_id, product_id, quantity_grams, rate_per_kg_cents, line_total_cents)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        args: [
          itemId,
          saleId,
          inputItem.productId,
          item.quantityGrams,
          item.ratePerKgCents,
          item.lineTotalCents,
        ],
      });

      // Fetch acquisition cost for stock valuation
      const stockSummary = await this.productsRepo.getProductStockSummary(inputItem.productId);
      const avgCost = stockSummary?.averageAcquisitionCostCents ?? item.ratePerKgCents;

      // Negative stock movement for sale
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
          MovementType.SALE,
          -item.quantityGrams, // stock reduction
          avgCost,
          DocumentType.SALE,
          saleId,
          docNumber,
          `Sale ${docNumber}`,
          now,
        ],
      });
    }

    // 3. Insert Sale Expenses
    if (input.expenses && input.expenses.length > 0) {
      for (const exp of input.expenses) {
        const expId = generateUUID();
        batch.push({
          sql: `
            INSERT INTO sale_expenses (id, sale_id, description, amount_cents)
            VALUES (?, ?, ?, ?)
          `,
          args: [expId, saleId, exp.description, exp.amountCents],
        });
      }
    }

    // 4. Handle Initial Customer Receipt
    let receiptDocNo: string | undefined;
    if (totals.receivedAmountCents > 0) {
      const receiptId = generateUUID();
      receiptDocNo = await this.getNextReceiptDocNumber(deviceCode);
      const method = input.paymentMethod || PaymentMethod.CASH;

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
          receiptDocNo,
          input.customerId,
          input.saleDate,
          totals.receivedAmountCents,
          method,
          docNumber,
          `Initial receipt for sale ${docNumber}`,
          userId,
          now,
        ],
      });

      // Receipt allocation
      batch.push({
        sql: `
          INSERT INTO customer_receipt_allocations (id, receipt_id, sale_id, allocated_amount_cents)
          VALUES (?, ?, ?, ?)
        `,
        args: [generateUUID(), receiptId, saleId, totals.receivedAmountCents],
      });

      // Cash ledger entry (Cash In)
      const lastLedgerRes = await this.client.execute(`SELECT running_balance_cents FROM cash_ledger ORDER BY created_at DESC LIMIT 1`);
      const currentBal = Number(lastLedgerRes.rows[0]?.running_balance_cents ?? 0);
      const newBal = currentBal + totals.receivedAmountCents;

      batch.push({
        sql: `
          INSERT INTO cash_ledger (
            id, entry_date, direction, amount_cents, payment_method,
            reference_type, reference_id, reference_doc_no, description,
            running_balance_cents, created_at
          ) VALUES (?, ?, 'IN', ?, ?, 'SALE_INITIAL_RECEIPT', ?, ?, ?, ?, ?)
        `,
        args: [
          generateUUID(),
          input.saleDate,
          totals.receivedAmountCents,
          method,
          receiptId,
          receiptDocNo,
          `Initial receipt for sale ${docNumber}`,
          newBal,
          now,
        ],
      });

      // Outbox operation for the receipt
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
            docNumber: receiptDocNo,
            customerId: input.customerId,
            receiptDate: input.saleDate,
            amountCents: totals.receivedAmountCents,
            paymentMethod: method,
            allocations: [{ saleId, allocatedAmountCents: totals.receivedAmountCents }],
            userId,
          }),
          now,
        ],
      });
    }

    // 5. Outbox Operation for Sale
    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, ?, 'sale', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        OperationType.CREATE_SALE,
        saleId,
        JSON.stringify({
          saleId,
          docNumber,
          saleDate: input.saleDate,
          customerId: input.customerId,
          items: input.items,
          expenses: input.expenses,
          subtotalCents: totals.subtotalCents,
          totalExpenseCents: totals.totalExpenseCents,
          totalAmountCents: totals.totalAmountCents,
          receivedAmountCents: totals.receivedAmountCents,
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

    return (await this.getSaleById(saleId))!;
  }

  async getSaleById(id: string): Promise<Sale | null> {
    const saleRes = await this.client.execute({
      sql: `
        SELECT s.*, parties.name as customer_name
        FROM sales s
        LEFT JOIN parties ON s.customer_id = parties.id
        WHERE s.id = ?
      `,
      args: [id],
    });

    const row = saleRes.rows[0];
    if (!row) return null;

    const itemsRes = await this.client.execute({
      sql: `
        SELECT si.*, prod.name as product_name
        FROM sale_items si
        LEFT JOIN products prod ON si.product_id = prod.id
        WHERE si.sale_id = ?
      `,
      args: [id],
    });

    const expRes = await this.client.execute({
      sql: `SELECT * FROM sale_expenses WHERE sale_id = ?`,
      args: [id],
    });

    return {
      id: String(row.id),
      docNumber: String(row.doc_number),
      saleDate: String(row.sale_date),
      customerId: String(row.customer_id),
      customerName: row.customer_name ? String(row.customer_name) : undefined,
      subtotalCents: Number(row.subtotal_cents),
      totalExpenseCents: Number(row.total_expense_cents),
      totalAmountCents: Number(row.total_amount_cents),
      receivedAmountCents: Number(row.received_amount_cents),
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
        saleId: String(i.sale_id),
        productId: String(i.product_id),
        productName: i.product_name ? String(i.product_name) : undefined,
        quantityGrams: Number(i.quantity_grams),
        ratePerKgCents: Number(i.rate_per_kg_cents),
        lineTotalCents: Number(i.line_total_cents),
      })),
      expenses: expRes.rows.map((e) => ({
        id: String(e.id),
        saleId: String(e.sale_id),
        description: String(e.description),
        amountCents: Number(e.amount_cents),
      })),
    };
  }

  async listSales(options?: {
    customerId?: string;
    paymentStatus?: PaymentStatus;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<Sale[]> {
    let sql = `
      SELECT s.*, parties.name as customer_name
      FROM sales s
      LEFT JOIN parties ON s.customer_id = parties.id
      WHERE 1=1
    `;
    const args: any[] = [];

    if (options?.customerId) {
      sql += ` AND s.customer_id = ?`;
      args.push(options.customerId);
    }
    if (options?.paymentStatus) {
      sql += ` AND s.payment_status = ?`;
      args.push(options.paymentStatus);
    }
    if (options?.startDate) {
      sql += ` AND s.sale_date >= ?`;
      args.push(options.startDate);
    }
    if (options?.endDate) {
      sql += ` AND s.sale_date <= ?`;
      args.push(options.endDate);
    }
    if (options?.search) {
      sql += ` AND (s.doc_number LIKE ? OR parties.name LIKE ?)`;
      const term = `%${options.search}%`;
      args.push(term, term);
    }

    sql += ` ORDER BY s.sale_date DESC, s.created_at DESC`;

    const res = await this.client.execute({ sql, args });

    return res.rows.map((row) => ({
      id: String(row.id),
      docNumber: String(row.doc_number),
      saleDate: String(row.sale_date),
      customerId: String(row.customer_id),
      customerName: row.customer_name ? String(row.customer_name) : undefined,
      subtotalCents: Number(row.subtotal_cents),
      totalExpenseCents: Number(row.total_expense_cents),
      totalAmountCents: Number(row.total_amount_cents),
      receivedAmountCents: Number(row.received_amount_cents),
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

  async cancelSale(saleId: string, userId: string, deviceCode: string): Promise<boolean> {
    const sale = await this.getSaleById(saleId);
    if (!sale || sale.isCancelled) return false;

    const now = new Date().toISOString();
    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Mark sale cancelled
    batch.push({
      sql: `UPDATE sales SET is_cancelled = 1, updated_at = ? WHERE id = ?`,
      args: [now, saleId],
    });

    // 2. Add returning stock movements (positive quantity: restores stock)
    if (sale.items) {
      for (const item of sale.items) {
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
            MovementType.SALE_RETURN,
            item.quantityGrams, // positive restores stock
            item.ratePerKgCents,
            DocumentType.SALE,
            sale.id,
            sale.docNumber,
            `Cancellation of Sale ${sale.docNumber}`,
            now,
          ],
        });
      }
    }

    // 3. Outbox Operation
    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, ?, 'sale', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        OperationType.CANCEL_SALE,
        saleId,
        JSON.stringify({ saleId, docNumber: sale.docNumber, userId, cancelledAt: now }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');
    return true;
  }
}
