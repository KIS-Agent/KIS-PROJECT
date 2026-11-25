import { Client } from '@libsql/client';
import {
  FinancialSummary,
  CashLedgerEntry,
} from '@inventory/shared';
import {
  calculateGrossProfit,
  calculateNetProfit,
} from '@inventory/business-rules';
import { ProductsRepository } from './products.repository.js';

export class ReportsRepository {
  constructor(
    private client: Client,
    private productsRepo: ProductsRepository
  ) {}

  async getCashbookEntries(options?: {
    startDate?: string;
    endDate?: string;
    paymentMethod?: string;
  }): Promise<CashLedgerEntry[]> {
    let sql = `SELECT * FROM cash_ledger WHERE 1=1`;
    const args: any[] = [];

    if (options?.startDate) {
      sql += ` AND entry_date >= ?`;
      args.push(options.startDate);
    }
    if (options?.endDate) {
      sql += ` AND entry_date <= ?`;
      args.push(options.endDate);
    }
    if (options?.paymentMethod) {
      sql += ` AND payment_method = ?`;
      args.push(options.paymentMethod);
    }

    sql += ` ORDER BY entry_date ASC, created_at ASC`;
    const res = await this.client.execute({ sql, args });

    return res.rows.map((row) => ({
      id: String(row.id),
      entryDate: String(row.entry_date),
      direction: row.direction as 'IN' | 'OUT',
      amountCents: Number(row.amount_cents),
      paymentMethod: row.payment_method as any,
      referenceType: row.reference_type ? String(row.reference_type) : undefined,
      referenceId: row.reference_id ? String(row.reference_id) : undefined,
      referenceDocNo: row.reference_doc_no ? String(row.reference_doc_no) : undefined,
      description: String(row.description),
      runningBalanceCents: Number(row.running_balance_cents),
      createdAt: String(row.created_at),
    }));
  }

  async getFinancialSummary(startDate: string, endDate: string): Promise<FinancialSummary> {
    // 1. Cash In & Out
    const cashInRes = await this.client.execute({
      sql: `SELECT COALESCE(SUM(amount_cents), 0) as total FROM cash_ledger WHERE direction = 'IN' AND entry_date >= ? AND entry_date <= ?`,
      args: [startDate, endDate],
    });
    const cashOutRes = await this.client.execute({
      sql: `SELECT COALESCE(SUM(amount_cents), 0) as total FROM cash_ledger WHERE direction = 'OUT' AND entry_date >= ? AND entry_date <= ?`,
      args: [startDate, endDate],
    });

    const priorCashRes = await this.client.execute({
      sql: `SELECT running_balance_cents FROM cash_ledger WHERE entry_date < ? ORDER BY entry_date DESC, created_at DESC LIMIT 1`,
      args: [startDate],
    });

    const cashReceived = Number(cashInRes.rows[0]?.total ?? 0);
    const cashPaid = Number(cashOutRes.rows[0]?.total ?? 0);
    const openingCash = Number(priorCashRes.rows[0]?.running_balance_cents ?? 0);
    const closingCash = openingCash + cashReceived - cashPaid;

    // 2. Purchases & Sales totals in period
    const purchasesRes = await this.client.execute({
      sql: `SELECT COALESCE(SUM(total_amount_cents), 0) as total FROM purchases WHERE is_cancelled = 0 AND purchase_date >= ? AND purchase_date <= ?`,
      args: [startDate, endDate],
    });
    const salesRes = await this.client.execute({
      sql: `SELECT COALESCE(SUM(total_amount_cents), 0) as total FROM sales WHERE is_cancelled = 0 AND sale_date >= ? AND sale_date <= ?`,
      args: [startDate, endDate],
    });

    const totalPurchases = Number(purchasesRes.rows[0]?.total ?? 0);
    const totalSales = Number(salesRes.rows[0]?.total ?? 0);

    // 3. COGS calculation based on stock movements for sales in period
    const cogsRes = await this.client.execute({
      sql: `
        SELECT COALESCE(SUM((ABS(quantity_grams) * unit_cost_cents) / 1000), 0) as cogs
        FROM stock_movements
        WHERE movement_type = 'SALE' AND created_at >= ? AND created_at <= ?
      `,
      args: [`${startDate}T00:00:00.000Z`, `${endDate}T23:59:59.999Z`],
    });
    const costOfGoodsSold = Number(cogsRes.rows[0]?.cogs ?? 0);

    // 4. Shop Operating Expenses
    const expensesRes = await this.client.execute({
      sql: `SELECT COALESCE(SUM(amount_cents), 0) as total FROM shop_expenses WHERE is_reversed = 0 AND expense_date >= ? AND expense_date <= ?`,
      args: [startDate, endDate],
    });
    const operatingExpenses = Number(expensesRes.rows[0]?.total ?? 0);

    // 5. Total outstanding payables & receivables
    const payablesRes = await this.client.execute(`
      SELECT
        (SELECT COALESCE(SUM(opening_payable_cents), 0) FROM parties WHERE is_vendor = 1) +
        (SELECT COALESCE(SUM(remaining_amount_cents), 0) FROM purchases WHERE is_cancelled = 0) as total
    `);
    const receivablesRes = await this.client.execute(`
      SELECT
        (SELECT COALESCE(SUM(opening_receivable_cents), 0) FROM parties WHERE is_customer = 1) +
        (SELECT COALESCE(SUM(remaining_amount_cents), 0) FROM sales WHERE is_cancelled = 0) as total
    `);

    const totalPayables = Number(payablesRes.rows[0]?.total ?? 0);
    const totalReceivables = Number(receivablesRes.rows[0]?.total ?? 0);

    // 6. Total current stock valuation
    const stockSummaries = await this.productsRepo.listAllProductStockSummaries();
    const totalStockValuation = stockSummaries.reduce((acc, s) => acc + s.estimatedValuationCents, 0);

    const grossProfit = calculateGrossProfit(totalSales, costOfGoodsSold);
    const netProfit = calculateNetProfit(grossProfit, operatingExpenses);

    return {
      periodStart: startDate,
      periodEnd: endDate,
      openingCashCents: openingCash,
      cashReceivedCents: cashReceived,
      cashPaidCents: cashPaid,
      closingCashCents: closingCash,
      totalPurchasesCents: totalPurchases,
      totalSalesCents: totalSales,
      costOfGoodsSoldCents: costOfGoodsSold,
      grossProfitCents: grossProfit,
      operatingExpensesCents: operatingExpenses,
      netProfitCents: netProfit,
      totalPayablesCents: totalPayables,
      totalReceivablesCents: totalReceivables,
      totalStockValuationCents: totalStockValuation,
    };
  }

  async getMonthlyBusinessReport(year: number): Promise<Array<{
    month: string;
    purchasesCents: number;
    salesCents: number;
    cogsCents: number;
    grossProfitCents: number;
    expensesCents: number;
    netProfitCents: number;
  }>> {
    const months = [
      '01', '02', '03', '04', '05', '06',
      '07', '08', '09', '10', '11', '12',
    ];

    const results = [];

    for (const m of months) {
      const start = `${year}-${m}-01`;
      const end = `${year}-${m}-31`;

      const summary = await this.getFinancialSummary(start, end);
      results.push({
        month: `${year}-${m}`,
        purchasesCents: summary.totalPurchasesCents,
        salesCents: summary.totalSalesCents,
        cogsCents: summary.costOfGoodsSoldCents,
        grossProfitCents: summary.grossProfitCents,
        expensesCents: summary.operatingExpensesCents,
        netProfitCents: summary.netProfitCents,
      });
    }

    return results;
  }

  async getTransactionReport(
    startDate: string,
    endDate: string
  ): Promise<
    Array<{
      id: string;
      date: string;
      voucherNo: string;
      accountNo: string;
      accountName: string;
      type: 'PURCHASE' | 'SALE' | 'RECEIPT' | 'PAYMENT' | 'EXPENSE';
      description: string;
      purchaseAmountCents: number;
      saleAmountCents: number;
      debitCents: number;
      creditCents: number;
      runningBalanceCents: number;
    }>
  > {
    // 1. Purchases with purchased item names, quantities, and rates
    const purchasesRes = await this.client.execute({
      sql: `
        SELECT
          p.id,
          p.purchase_date as date,
          p.doc_number as voucher_no,
          COALESCE(v.code, '-') as account_no,
          COALESCE(v.name, 'Supplier') as account_name,
          'PURCHASE' as type,
          p.total_amount_cents,
          p.created_at,
          COALESCE(
            (
              SELECT GROUP_CONCAT(pr.name || ' (' || CAST(ROUND(pi.quantity_grams / 1000.0, 1) AS TEXT) || ' KG @ Rs.' || CAST(ROUND(pi.rate_per_kg_cents / 100.0, 2) AS TEXT) || ')', ', ')
              FROM purchase_items pi
              JOIN products pr ON pi.product_id = pr.id
              WHERE pi.purchase_id = p.id
            ),
            p.notes,
            'Purchase Voucher'
          ) as description
        FROM purchases p
        LEFT JOIN parties v ON p.vendor_id = v.id
        WHERE p.is_cancelled = 0
          AND p.purchase_date >= ?
          AND p.purchase_date <= ?
      `,
      args: [startDate, endDate],
    });

    // 2. Sales with sold item names, quantities, and rates
    const salesRes = await this.client.execute({
      sql: `
        SELECT
          s.id,
          s.sale_date as date,
          s.doc_number as voucher_no,
          COALESCE(c.code, '-') as account_no,
          COALESCE(c.name, 'Customer') as account_name,
          'SALE' as type,
          s.total_amount_cents,
          s.created_at,
          COALESCE(
            (
              SELECT GROUP_CONCAT(pr.name || ' (' || CAST(ROUND(si.quantity_grams / 1000.0, 1) AS TEXT) || ' KG @ Rs.' || CAST(ROUND(si.rate_per_kg_cents / 100.0, 2) AS TEXT) || ')', ', ')
              FROM sale_items si
              JOIN products pr ON si.product_id = pr.id
              WHERE si.sale_id = s.id
            ),
            s.notes,
            'Sales Invoice'
          ) as description
        FROM sales s
        LEFT JOIN parties c ON s.customer_id = c.id
        WHERE s.is_cancelled = 0
          AND s.sale_date >= ?
          AND s.sale_date <= ?
      `,
      args: [startDate, endDate],
    });

    // 3. Shop Expenses
    const expensesRes = await this.client.execute({
      sql: `
        SELECT
          e.id,
          e.expense_date as date,
          e.doc_number as voucher_no,
          'EXP' as account_no,
          COALESCE(e.category, 'Expense') as account_name,
          'EXPENSE' as type,
          e.amount_cents as total_amount_cents,
          e.created_at,
          COALESCE(e.description, e.category) as description
        FROM shop_expenses e
        WHERE e.is_reversed = 0
          AND e.expense_date >= ?
          AND e.expense_date <= ?
      `,
      args: [startDate, endDate],
    });

    // 4. Customer Receipts
    const receiptsRes = await this.client.execute({
      sql: `
        SELECT
          cr.id,
          cr.receipt_date as date,
          cr.doc_number as voucher_no,
          COALESCE(c.code, '-') as account_no,
          COALESCE(c.name, 'Customer') as account_name,
          'RECEIPT' as type,
          cr.amount_cents as total_amount_cents,
          cr.created_at,
          'Receipt (' || cr.payment_method || (CASE WHEN cr.reference_no IS NOT NULL AND cr.reference_no != '' THEN ' Ref: ' || cr.reference_no ELSE '' END) || (CASE WHEN cr.notes IS NOT NULL AND cr.notes != '' THEN ' - ' || cr.notes ELSE '' END) || ')' as description
        FROM customer_receipts cr
        LEFT JOIN parties c ON cr.customer_id = c.id
        WHERE cr.receipt_date >= ?
          AND cr.receipt_date <= ?
      `,
      args: [startDate, endDate],
    });

    // 5. Vendor Payments
    const paymentsRes = await this.client.execute({
      sql: `
        SELECT
          vp.id,
          vp.payment_date as date,
          vp.doc_number as voucher_no,
          COALESCE(v.code, '-') as account_no,
          COALESCE(v.name, 'Supplier') as account_name,
          'PAYMENT' as type,
          vp.amount_cents as total_amount_cents,
          vp.created_at,
          'Payment (' || vp.payment_method || (CASE WHEN vp.reference_no IS NOT NULL AND vp.reference_no != '' THEN ' Ref: ' || vp.reference_no ELSE '' END) || (CASE WHEN vp.notes IS NOT NULL AND vp.notes != '' THEN ' - ' || vp.notes ELSE '' END) || ')' as description
        FROM vendor_payments vp
        LEFT JOIN parties v ON vp.vendor_id = v.id
        WHERE vp.payment_date >= ?
          AND vp.payment_date <= ?
      `,
      args: [startDate, endDate],
    });

    // Aggregate all transactions
    const rawItems: Array<{
      id: string;
      date: string;
      voucherNo: string;
      accountNo: string;
      accountName: string;
      type: 'PURCHASE' | 'SALE' | 'RECEIPT' | 'PAYMENT' | 'EXPENSE';
      description: string;
      purchaseAmountCents: number;
      saleAmountCents: number;
      debitCents: number;
      creditCents: number;
      createdAt: string;
    }> = [];

    for (const r of purchasesRes.rows) {
      const amt = Number(r.total_amount_cents);
      rawItems.push({
        id: String(r.id),
        date: String(r.date),
        voucherNo: String(r.voucher_no),
        accountNo: String(r.account_no),
        accountName: String(r.account_name),
        type: 'PURCHASE',
        description: String(r.description || 'Purchase Bill'),
        purchaseAmountCents: amt,
        saleAmountCents: 0,
        debitCents: 0,
        creditCents: amt,
        createdAt: String(r.created_at),
      });
    }

    for (const r of salesRes.rows) {
      const amt = Number(r.total_amount_cents);
      rawItems.push({
        id: String(r.id),
        date: String(r.date),
        voucherNo: String(r.voucher_no),
        accountNo: String(r.account_no),
        accountName: String(r.account_name),
        type: 'SALE',
        description: String(r.description || 'Sales Invoice'),
        purchaseAmountCents: 0,
        saleAmountCents: amt,
        debitCents: amt,
        creditCents: 0,
        createdAt: String(r.created_at),
      });
    }

    for (const r of expensesRes.rows) {
      const amt = Number(r.total_amount_cents);
      rawItems.push({
        id: String(r.id),
        date: String(r.date),
        voucherNo: String(r.voucher_no),
        accountNo: String(r.account_no),
        accountName: String(r.account_name),
        type: 'EXPENSE',
        description: String(r.description || 'Shop Expense'),
        purchaseAmountCents: 0,
        saleAmountCents: 0,
        debitCents: 0,
        creditCents: amt,
        createdAt: String(r.created_at),
      });
    }

    for (const r of receiptsRes.rows) {
      const amt = Number(r.total_amount_cents);
      rawItems.push({
        id: String(r.id),
        date: String(r.date),
        voucherNo: String(r.voucher_no),
        accountNo: String(r.account_no),
        accountName: String(r.account_name),
        type: 'RECEIPT',
        description: String(r.description || 'Customer Receipt'),
        purchaseAmountCents: 0,
        saleAmountCents: 0,
        debitCents: amt,
        creditCents: 0,
        createdAt: String(r.created_at),
      });
    }

    for (const r of paymentsRes.rows) {
      const amt = Number(r.total_amount_cents);
      rawItems.push({
        id: String(r.id),
        date: String(r.date),
        voucherNo: String(r.voucher_no),
        accountNo: String(r.account_no),
        accountName: String(r.account_name),
        type: 'PAYMENT',
        description: String(r.description || 'Supplier Payment'),
        purchaseAmountCents: 0,
        saleAmountCents: 0,
        debitCents: 0,
        creditCents: amt,
        createdAt: String(r.created_at),
      });
    }

    // Sort chronologically
    rawItems.sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return a.createdAt.localeCompare(b.createdAt);
    });

    // Compute running balance
    let runningBalance = 0;
    return rawItems.map((item) => {
      runningBalance += item.debitCents - item.creditCents;
      return {
        ...item,
        runningBalanceCents: runningBalance,
      };
    });
  }
}
