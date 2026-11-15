import { Client } from '@libsql/client';
import {
  generateUUID,
  Party,
  PartyInput,
  VendorAccountSummary,
  CustomerAccountSummary,
  OperationType,
} from '@inventory/shared';

export interface RunningStatementEntry {
  date: string;
  type: 'PURCHASE' | 'VENDOR_PAYMENT' | 'SALE' | 'CUSTOMER_RECEIPT' | 'OPENING';
  docNumber: string;
  referenceNo?: string;
  debitCents: number;
  creditCents: number;
  runningBalanceCents: number;
  notes?: string;
}

export class PartiesRepository {
  constructor(private client: Client) {}

  async createParty(input: PartyInput, deviceCode: string): Promise<Party> {
    const id = generateUUID();
    const now = new Date().toISOString();

    await this.client.batch(
      [
        {
          sql: `
            INSERT INTO parties (
              id, code, name, phone, address, is_vendor, is_customer,
              opening_payable_cents, opening_receivable_cents, notes, active,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
          args: [
            id,
            input.code,
            input.name,
            input.phone || null,
            input.address || null,
            input.isVendor ? 1 : 0,
            input.isCustomer ? 1 : 0,
            input.openingPayableCents || 0,
            input.openingReceivableCents || 0,
            input.notes || null,
            input.active ? 1 : 0,
            now,
            now,
          ],
        },
        {
          sql: `
            INSERT INTO sync_outbox (
              id, operation_id, device_id, operation_type, entity_type,
              entity_id, payload, attempts, status, created_at
            ) VALUES (?, ?, ?, ?, 'party', ?, ?, 0, 'PENDING', ?)
          `,
          args: [
            generateUUID(),
            generateUUID(),
            deviceCode,
            OperationType.UPSERT_PARTY,
            id,
            JSON.stringify({ partyId: id, ...input }),
            now,
          ],
        },
      ],
      'write'
    );

    return (await this.getPartyById(id))!;
  }

  async updateParty(id: string, input: Partial<PartyInput>, deviceCode: string): Promise<Party | null> {
    const existing = await this.getPartyById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const updated = { ...existing, ...input };

    await this.client.batch(
      [
        {
          sql: `
            UPDATE parties SET
              code = ?, name = ?, phone = ?, address = ?,
              is_vendor = ?, is_customer = ?,
              opening_payable_cents = ?, opening_receivable_cents = ?,
              notes = ?, active = ?, updated_at = ?
            WHERE id = ?
          `,
          args: [
            updated.code,
            updated.name,
            updated.phone || null,
            updated.address || null,
            updated.isVendor ? 1 : 0,
            updated.isCustomer ? 1 : 0,
            updated.openingPayableCents,
            updated.openingReceivableCents,
            updated.notes || null,
            updated.active ? 1 : 0,
            now,
            id,
          ],
        },
        {
          sql: `
            INSERT INTO sync_outbox (
              id, operation_id, device_id, operation_type, entity_type,
              entity_id, payload, attempts, status, created_at
            ) VALUES (?, ?, ?, ?, 'party', ?, ?, 0, 'PENDING', ?)
          `,
          args: [
            generateUUID(),
            generateUUID(),
            deviceCode,
            OperationType.UPSERT_PARTY,
            id,
            JSON.stringify({ partyId: id, ...updated }),
            now,
          ],
        },
      ],
      'write'
    );

    return await this.getPartyById(id);
  }

  async getPartyById(id: string): Promise<Party | null> {
    const res = await this.client.execute({
      sql: `SELECT * FROM parties WHERE id = ?`,
      args: [id],
    });
    const row = res.rows[0];
    if (!row) return null;
    return this.mapRowToParty(row);
  }

  async listParties(options?: {
    isVendor?: boolean;
    isCustomer?: boolean;
    activeOnly?: boolean;
    search?: string;
  }): Promise<Party[]> {
    let sql = `SELECT * FROM parties WHERE 1=1`;
    const args: any[] = [];

    if (options?.isVendor !== undefined) {
      sql += ` AND is_vendor = ?`;
      args.push(options.isVendor ? 1 : 0);
    }
    if (options?.isCustomer !== undefined) {
      sql += ` AND is_customer = ?`;
      args.push(options.isCustomer ? 1 : 0);
    }
    if (options?.activeOnly) {
      sql += ` AND active = 1`;
    }
    if (options?.search) {
      sql += ` AND (name LIKE ? OR code LIKE ? OR phone LIKE ?)`;
      const s = `%${options.search}%`;
      args.push(s, s, s);
    }

    sql += ` ORDER BY name ASC`;
    const res = await this.client.execute({ sql, args });
    return res.rows.map(this.mapRowToParty);
  }

  async getVendorSummary(vendorId: string): Promise<VendorAccountSummary | null> {
    const party = await this.getPartyById(vendorId);
    if (!party || !party.isVendor) return null;

    const purchasesRes = await this.client.execute({
      sql: `
        SELECT COALESCE(SUM(total_amount_cents), 0) as total_purchases
        FROM purchases
        WHERE vendor_id = ? AND is_cancelled = 0
      `,
      args: [vendorId],
    });

    const paymentsRes = await this.client.execute({
      sql: `
        SELECT COALESCE(SUM(amount_cents), 0) as total_payments
        FROM vendor_payments
        WHERE vendor_id = ?
      `,
      args: [vendorId],
    });

    const totalPurchases = Number(purchasesRes.rows[0]?.total_purchases ?? 0);
    const totalPayments = Number(paymentsRes.rows[0]?.total_payments ?? 0);
    const remaining = party.openingPayableCents + totalPurchases - totalPayments;

    return {
      vendorId: party.id,
      vendorName: party.name,
      phone: party.phone,
      openingPayableCents: party.openingPayableCents,
      totalPurchasesCents: totalPurchases,
      totalPaymentsCents: totalPayments,
      remainingPayableCents: Math.max(0, remaining),
      advanceCents: remaining < 0 ? Math.abs(remaining) : 0,
    };
  }

  async getCustomerSummary(customerId: string): Promise<CustomerAccountSummary | null> {
    const party = await this.getPartyById(customerId);
    if (!party || !party.isCustomer) return null;

    const salesRes = await this.client.execute({
      sql: `
        SELECT COALESCE(SUM(total_amount_cents), 0) as total_sales
        FROM sales
        WHERE customer_id = ? AND is_cancelled = 0
      `,
      args: [customerId],
    });

    const receiptsRes = await this.client.execute({
      sql: `
        SELECT COALESCE(SUM(amount_cents), 0) as total_receipts
        FROM customer_receipts
        WHERE customer_id = ?
      `,
      args: [customerId],
    });

    const totalSales = Number(salesRes.rows[0]?.total_sales ?? 0);
    const totalReceipts = Number(receiptsRes.rows[0]?.total_receipts ?? 0);
    const remaining = party.openingReceivableCents + totalSales - totalReceipts;

    return {
      customerId: party.id,
      customerName: party.name,
      phone: party.phone,
      openingReceivableCents: party.openingReceivableCents,
      totalSalesCents: totalSales,
      totalReceiptsCents: totalReceipts,
      remainingReceivableCents: Math.max(0, remaining),
      advanceCents: remaining < 0 ? Math.abs(remaining) : 0,
    };
  }

  async getVendorRunningStatement(vendorId: string): Promise<RunningStatementEntry[]> {
    const party = await this.getPartyById(vendorId);
    if (!party) return [];

    const entries: RunningStatementEntry[] = [];
    let balance = party.openingPayableCents;

    if (party.openingPayableCents > 0) {
      entries.push({
        date: party.createdAt.slice(0, 10),
        type: 'OPENING',
        docNumber: 'OPENING-BALANCE',
        debitCents: 0,
        creditCents: party.openingPayableCents,
        runningBalanceCents: balance,
        notes: 'Opening Payable Balance',
      });
    }

    const purchasesRes = await this.client.execute({
      sql: `
        SELECT doc_number, purchase_date, total_amount_cents, notes, supplier_voucher_no
        FROM purchases
        WHERE vendor_id = ? AND is_cancelled = 0
        ORDER BY purchase_date ASC, created_at ASC
      `,
      args: [vendorId],
    });

    const paymentsRes = await this.client.execute({
      sql: `
        SELECT doc_number, payment_date, amount_cents, notes, reference_no
        FROM vendor_payments
        WHERE vendor_id = ?
        ORDER BY payment_date ASC, created_at ASC
      `,
      args: [vendorId],
    });

    const allEvents: Array<{
      date: string;
      type: 'PURCHASE' | 'VENDOR_PAYMENT';
      item: any;
    }> = [
      ...purchasesRes.rows.map((p) => ({ date: String(p.purchase_date), type: 'PURCHASE' as const, item: p })),
      ...paymentsRes.rows.map((pm) => ({ date: String(pm.payment_date), type: 'VENDOR_PAYMENT' as const, item: pm })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    for (const event of allEvents) {
      if (event.type === 'PURCHASE') {
        const amt = Number(event.item.total_amount_cents);
        balance += amt;
        entries.push({
          date: event.date,
          type: 'PURCHASE',
          docNumber: String(event.item.doc_number),
          referenceNo: event.item.supplier_voucher_no ? String(event.item.supplier_voucher_no) : undefined,
          debitCents: 0,
          creditCents: amt,
          runningBalanceCents: balance,
          notes: event.item.notes ? String(event.item.notes) : undefined,
        });
      } else {
        const amt = Number(event.item.amount_cents);
        balance -= amt;
        entries.push({
          date: event.date,
          type: 'VENDOR_PAYMENT',
          docNumber: String(event.item.doc_number),
          referenceNo: event.item.reference_no ? String(event.item.reference_no) : undefined,
          debitCents: amt,
          creditCents: 0,
          runningBalanceCents: balance,
          notes: event.item.notes ? String(event.item.notes) : undefined,
        });
      }
    }

    return entries;
  }

  private mapRowToParty(row: any): Party {
    return {
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      phone: row.phone ? String(row.phone) : undefined,
      address: row.address ? String(row.address) : undefined,
      isVendor: Boolean(row.is_vendor),
      isCustomer: Boolean(row.is_customer),
      openingPayableCents: Number(row.opening_payable_cents),
      openingReceivableCents: Number(row.opening_receivable_cents),
      notes: row.notes ? String(row.notes) : undefined,
      active: Boolean(row.active),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }
}
