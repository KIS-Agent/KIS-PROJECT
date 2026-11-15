import { Client } from '@libsql/client';
import {
  generateUUID,
  formatDocumentNumber,
  ShopExpense,
  ShopExpenseInput,
  SyncStatus,
  OperationType,
} from '@inventory/shared';

export class ExpensesRepository {
  constructor(private client: Client) {}

  async getNextDocumentNumber(deviceCode: string): Promise<string> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) as count FROM shop_expenses WHERE doc_number LIKE ?`,
      args: [`EXP-${deviceCode}-%`],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return formatDocumentNumber('EXP', deviceCode, count + 1);
  }

  async createExpense(
    input: ShopExpenseInput,
    userId: string,
    deviceCode: string
  ): Promise<ShopExpense> {
    const expenseId = generateUUID();
    const docNumber = await this.getNextDocumentNumber(deviceCode);
    const now = new Date().toISOString();

    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Insert Shop Expense
    batch.push({
      sql: `
        INSERT INTO shop_expenses (
          id, doc_number, expense_date, category, custom_category,
          description, amount_cents, payment_method, created_by_user_id,
          is_reversed, sync_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        expenseId,
        docNumber,
        input.expenseDate,
        input.category,
        input.customCategory || null,
        input.description,
        input.amountCents,
        input.paymentMethod,
        userId,
        now,
      ],
    });

    // 2. Insert into Cash Ledger (Cash Out)
    const lastLedgerRes = await this.client.execute(`SELECT running_balance_cents FROM cash_ledger ORDER BY created_at DESC LIMIT 1`);
    const currentBal = Number(lastLedgerRes.rows[0]?.running_balance_cents ?? 0);
    const newBal = currentBal - input.amountCents;

    batch.push({
      sql: `
        INSERT INTO cash_ledger (
          id, entry_date, direction, amount_cents, payment_method,
          reference_type, reference_id, reference_doc_no, description,
          running_balance_cents, created_at
        ) VALUES (?, ?, 'OUT', ?, ?, 'SHOP_EXPENSE', ?, ?, ?, ?, ?)
      `,
      args: [
        generateUUID(),
        input.expenseDate,
        input.amountCents,
        input.paymentMethod,
        expenseId,
        docNumber,
        `Shop Expense: ${input.category} - ${input.description}`,
        newBal,
        now,
      ],
    });

    // 3. Outbox Operation
    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, ?, 'shop_expense', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        OperationType.CREATE_SHOP_EXPENSE,
        expenseId,
        JSON.stringify({
          expenseId,
          docNumber,
          expenseDate: input.expenseDate,
          category: input.category,
          customCategory: input.customCategory,
          description: input.description,
          amountCents: input.amountCents,
          paymentMethod: input.paymentMethod,
          userId,
        }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');
    return (await this.getExpenseById(expenseId))!;
  }

  async getExpenseById(id: string): Promise<ShopExpense | null> {
    const res = await this.client.execute({
      sql: `SELECT * FROM shop_expenses WHERE id = ?`,
      args: [id],
    });
    const row = res.rows[0];
    if (!row) return null;
    return this.mapRowToExpense(row);
  }

  async listExpenses(options?: {
    category?: string;
    startDate?: string;
    endDate?: string;
    includeReversed?: boolean;
  }): Promise<ShopExpense[]> {
    let sql = `SELECT * FROM shop_expenses WHERE 1=1`;
    const args: any[] = [];

    if (!options?.includeReversed) {
      sql += ` AND is_reversed = 0`;
    }
    if (options?.category) {
      sql += ` AND category = ?`;
      args.push(options.category);
    }
    if (options?.startDate) {
      sql += ` AND expense_date >= ?`;
      args.push(options.startDate);
    }
    if (options?.endDate) {
      sql += ` AND expense_date <= ?`;
      args.push(options.endDate);
    }

    sql += ` ORDER BY expense_date DESC, created_at DESC`;
    const res = await this.client.execute({ sql, args });
    return res.rows.map(this.mapRowToExpense);
  }

  async reverseExpense(expenseId: string, userId: string, reason: string): Promise<boolean> {
    const exp = await this.getExpenseById(expenseId);
    if (!exp || exp.isReversed) return false;

    const now = new Date().toISOString();
    const batch: Array<{ sql: string; args: any[] }> = [];

    // 1. Mark reversed
    batch.push({
      sql: `UPDATE shop_expenses SET is_reversed = 1 WHERE id = ?`,
      args: [expenseId],
    });

    // 2. Offsetting Cash Ledger entry (Cash In)
    const lastLedgerRes = await this.client.execute(`SELECT running_balance_cents FROM cash_ledger ORDER BY created_at DESC LIMIT 1`);
    const currentBal = Number(lastLedgerRes.rows[0]?.running_balance_cents ?? 0);
    const newBal = currentBal + exp.amountCents;

    batch.push({
      sql: `
        INSERT INTO cash_ledger (
          id, entry_date, direction, amount_cents, payment_method,
          reference_type, reference_id, reference_doc_no, description,
          running_balance_cents, created_at
        ) VALUES (?, ?, 'IN', ?, ?, 'EXPENSE_REVERSAL', ?, ?, ?, ?, ?)
      `,
      args: [
        generateUUID(),
        now.slice(0, 10),
        exp.amountCents,
        exp.paymentMethod,
        expenseId,
        exp.docNumber,
        `Reversal of Expense ${exp.docNumber}: ${reason}`,
        newBal,
        now,
      ],
    });

    await this.client.batch(batch, 'write');
    return true;
  }

  async listCategories(): Promise<Array<{ id: string; name: string; isCustom: boolean }>> {
    const res = await this.client.execute(`SELECT * FROM expense_categories WHERE active = 1 ORDER BY name ASC`);
    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      isCustom: Boolean(r.is_custom),
    }));
  }

  async addCustomCategory(name: string): Promise<void> {
    await this.client.execute({
      sql: `INSERT OR IGNORE INTO expense_categories (id, name, is_custom, active) VALUES (?, ?, 1, 1)`,
      args: [generateUUID(), name.trim()],
    });
  }

  private mapRowToExpense(row: any): ShopExpense {
    return {
      id: String(row.id),
      docNumber: String(row.doc_number),
      expenseDate: String(row.expense_date),
      category: String(row.category),
      customCategory: row.custom_category ? String(row.custom_category) : undefined,
      description: String(row.description),
      amountCents: Number(row.amount_cents),
      paymentMethod: row.payment_method as any,
      createdByUserId: String(row.created_by_user_id),
      isReversed: Boolean(row.is_reversed),
      syncStatus: row.sync_status as SyncStatus,
      createdAt: String(row.created_at),
    };
  }
}
