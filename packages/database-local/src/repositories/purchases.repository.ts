import { Client } from '@libsql/client';
import {
  generateUUID,
  formatDocumentNumber,
  CreatePurchaseInput,
  UpdatePurchaseInput,
  Purchase,
  PaymentStatus,
  SyncStatus,
  OperationType,
  DocumentType,
  MovementType,
  PaymentMethod,
  AuditLogChange,
  formatCurrency,
  formatKg,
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

  async updatePurchase(
    purchaseId: string,
    input: UpdatePurchaseInput,
    user: { id: string; username: string; fullName?: string; role?: string },
    deviceCode: string
  ): Promise<Purchase> {
    const existing = await this.getPurchaseById(purchaseId);
    if (!existing) {
      throw new Error(`Purchase with ID ${purchaseId} not found`);
    }
    if (existing.isCancelled) {
      throw new Error(`Cannot edit cancelled purchase ${existing.docNumber}`);
    }

    const now = new Date().toISOString();
    // Calculate new totals using existing paid amount
    const totals = calculatePurchaseTotals(input.items, existing.paidAmountCents);

    // Fetch product names for descriptive change logs
    const prodRes = await this.client.execute(`SELECT id, name FROM products`);
    const prodMap = new Map<string, string>();
    for (const r of prodRes.rows) {
      prodMap.set(String(r.id), String(r.name));
    }

    // Build diff of changes
    const changes: AuditLogChange[] = [];
    const changeDescriptions: string[] = [];

    // Compare date
    if (input.purchaseDate !== existing.purchaseDate) {
      changes.push({
        field: 'purchaseDate',
        fieldLabel: 'Purchase Date',
        before: existing.purchaseDate,
        after: input.purchaseDate,
      });
      changeDescriptions.push(`Date changed from ${existing.purchaseDate} to ${input.purchaseDate}`);
    }

    // Compare supplier voucher
    const oldVoucher = existing.supplierVoucherNo || '';
    const newVoucher = input.supplierVoucherNo || '';
    if (oldVoucher !== newVoucher) {
      changes.push({
        field: 'supplierVoucherNo',
        fieldLabel: 'Supplier Bill No',
        before: oldVoucher || '(none)',
        after: newVoucher || '(none)',
      });
      changeDescriptions.push(`Supplier Bill changed from "${oldVoucher || 'none'}" to "${newVoucher || 'none'}"`);
    }

    // Compare items (rate per KG and quantity)
    const oldItems = existing.items || [];
    for (let i = 0; i < input.items.length; i++) {
      const newItem = input.items[i];
      const oldItem = oldItems[i];
      const prodName = prodMap.get(newItem.productId) || 'Product';

      if (!oldItem) {
        changes.push({
          field: `item_${i}`,
          fieldLabel: `New Item: ${prodName}`,
          before: '(none)',
          after: `${formatKg(newItem.quantityGrams)} @ ${formatCurrency(newItem.ratePerKgCents)}/KG`,
        });
        changeDescriptions.push(`Added ${prodName} (${formatKg(newItem.quantityGrams)} @ ${formatCurrency(newItem.ratePerKgCents)}/KG)`);
      } else {
        if (oldItem.productId !== newItem.productId) {
          const oldProdName = prodMap.get(oldItem.productId) || 'Product';
          changes.push({
            field: `item_${i}_product`,
            fieldLabel: 'Product',
            before: oldProdName,
            after: prodName,
          });
          changeDescriptions.push(`Product changed from ${oldProdName} to ${prodName}`);
        }

        if (oldItem.ratePerKgCents !== newItem.ratePerKgCents) {
          changes.push({
            field: `item_${i}_rate`,
            fieldLabel: `${prodName} Rate`,
            before: formatCurrency(oldItem.ratePerKgCents),
            after: formatCurrency(newItem.ratePerKgCents),
            unit: 'Rs/KG',
          });
          changeDescriptions.push(
            `${prodName} price from ${formatCurrency(oldItem.ratePerKgCents)} to ${formatCurrency(newItem.ratePerKgCents)} / KG`
          );
        }

        if (oldItem.quantityGrams !== newItem.quantityGrams) {
          changes.push({
            field: `item_${i}_qty`,
            fieldLabel: `${prodName} Quantity`,
            before: formatKg(oldItem.quantityGrams),
            after: formatKg(newItem.quantityGrams),
            unit: 'KG',
          });
          changeDescriptions.push(
            `${prodName} quantity from ${formatKg(oldItem.quantityGrams)} to ${formatKg(newItem.quantityGrams)}`
          );
        }
      }
    }

    if (oldItems.length > input.items.length) {
      for (let i = input.items.length; i < oldItems.length; i++) {
        const removed = oldItems[i];
        const oldProdName = prodMap.get(removed.productId) || 'Product';
        changes.push({
          field: `item_${i}_removed`,
          fieldLabel: `Removed Item: ${oldProdName}`,
          before: `${formatKg(removed.quantityGrams)} @ ${formatCurrency(removed.ratePerKgCents)}/KG`,
          after: '(removed)',
        });
        changeDescriptions.push(`Removed ${oldProdName}`);
      }
    }

    // Compare totals
    if (existing.totalAmountCents !== totals.totalAmountCents) {
      changes.push({
        field: 'totalAmountCents',
        fieldLabel: 'Total Amount',
        before: formatCurrency(existing.totalAmountCents),
        after: formatCurrency(totals.totalAmountCents),
      });
      changeDescriptions.push(
        `Total amount from ${formatCurrency(existing.totalAmountCents)} to ${formatCurrency(totals.totalAmountCents)}`
      );
    }

    if (existing.remainingAmountCents !== totals.remainingAmountCents) {
      changes.push({
        field: 'remainingAmountCents',
        fieldLabel: 'Remaining Balance',
        before: formatCurrency(existing.remainingAmountCents),
        after: formatCurrency(totals.remainingAmountCents),
      });
    }

    const vendorName = existing.vendorName || 'vendor';
    const rolePrefix = user.role === 'EMPLOYEE' ? 'staff' : (user.role?.toLowerCase() || 'user');
    const mainSummary = changeDescriptions.length > 0
      ? `${rolePrefix}: ${user.username} edited buying from ${vendorName} (${changeDescriptions.join(', ')})`
      : `${rolePrefix}: ${user.username} edited buying from ${vendorName} (doc: ${existing.docNumber})`;

    const auditId = generateUUID();
    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Update purchase header
    batch.push({
      sql: `
        UPDATE purchases
        SET supplier_voucher_no = ?, purchase_date = ?, notes = ?,
            total_amount_cents = ?, remaining_amount_cents = ?, payment_status = ?,
            updated_at = ?
        WHERE id = ?
      `,
      args: [
        input.supplierVoucherNo || null,
        input.purchaseDate,
        input.notes || null,
        totals.totalAmountCents,
        totals.remainingAmountCents,
        totals.paymentStatus,
        now,
        purchaseId,
      ],
    });

    // 2. Clear old items and insert updated items
    batch.push({
      sql: `DELETE FROM purchase_items WHERE purchase_id = ?`,
      args: [purchaseId],
    });

    // Clear old stock movements for this purchase and re-record
    batch.push({
      sql: `DELETE FROM stock_movements WHERE reference_doc_type = 'PURCHASE' AND reference_doc_id = ?`,
      args: [purchaseId],
    });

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
          existing.docNumber,
          `Purchase ${existing.docNumber} (revised)`,
          now,
        ],
      });
    }

    // 3. Insert immutable audit log entry
    const auditDetails = {
      username: user.username,
      userFullName: user.fullName,
      userRole: user.role,
      docNumber: existing.docNumber,
      vendorName,
      summary: mainSummary,
      reason: input.reason || 'Staff purchase revision',
      changes,
      before: {
        totalAmountCents: existing.totalAmountCents,
        remainingAmountCents: existing.remainingAmountCents,
        purchaseDate: existing.purchaseDate,
        supplierVoucherNo: existing.supplierVoucherNo,
        items: existing.items,
      },
      after: {
        totalAmountCents: totals.totalAmountCents,
        remainingAmountCents: totals.remainingAmountCents,
        purchaseDate: input.purchaseDate,
        supplierVoucherNo: input.supplierVoucherNo,
        items: totals.lines,
      },
    };

    batch.push({
      sql: `
        INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, details, created_at)
        VALUES (?, ?, 'UPDATE', 'purchase', ?, ?, ?)
      `,
      args: [
        auditId,
        user.id,
        purchaseId,
        JSON.stringify(auditDetails),
        now,
      ],
    });

    // 4. Record sync outbox operation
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
        OperationType.UPDATE_PURCHASE,
        purchaseId,
        JSON.stringify({
          purchaseId,
          docNumber: existing.docNumber,
          supplierVoucherNo: input.supplierVoucherNo,
          purchaseDate: input.purchaseDate,
          items: input.items,
          totalAmountCents: totals.totalAmountCents,
          remainingAmountCents: totals.remainingAmountCents,
          paymentStatus: totals.paymentStatus,
          notes: input.notes,
          userId: user.id,
          reason: input.reason,
          auditDetails,
          updatedAt: now,
        }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');

    return (await this.getPurchaseById(purchaseId))!;
  }
}
