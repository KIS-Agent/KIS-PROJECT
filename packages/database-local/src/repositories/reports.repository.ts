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
}
