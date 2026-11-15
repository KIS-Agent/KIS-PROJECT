import { Client } from '@libsql/client';

export const SQLITE_INIT_DDL = `
CREATE TABLE IF NOT EXISTS local_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  offline_access_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  device_code TEXT NOT NULL UNIQUE,
  device_name TEXT NOT NULL,
  business_id TEXT NOT NULL,
  api_url TEXT NOT NULL,
  enrolled_at TEXT NOT NULL,
  last_sync_at TEXT,
  is_revoked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS parties (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  is_vendor INTEGER NOT NULL DEFAULT 0,
  is_customer INTEGER NOT NULL DEFAULT 0,
  opening_payable_cents INTEGER NOT NULL DEFAULT 0,
  opening_receivable_cents INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_parties_code ON parties(code);
CREATE INDEX IF NOT EXISTS idx_parties_vendor ON parties(is_vendor);
CREATE INDEX IF NOT EXISTS idx_parties_customer ON parties(is_customer);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sku TEXT,
  unit TEXT NOT NULL DEFAULT 'KG',
  opening_quantity_grams INTEGER NOT NULL DEFAULT 0,
  opening_value_cents INTEGER NOT NULL DEFAULT 0,
  reorder_threshold_grams INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_code ON products(code);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  doc_number TEXT NOT NULL UNIQUE,
  supplier_voucher_no TEXT,
  purchase_date TEXT NOT NULL,
  vendor_id TEXT NOT NULL REFERENCES parties(id),
  total_amount_cents INTEGER NOT NULL,
  paid_amount_cents INTEGER NOT NULL DEFAULT 0,
  remaining_amount_cents INTEGER NOT NULL,
  payment_status TEXT NOT NULL,
  payment_method TEXT,
  notes TEXT,
  created_by_user_id TEXT NOT NULL,
  is_cancelled INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_purchases_doc ON purchases(doc_number);
CREATE INDEX IF NOT EXISTS idx_purchases_vendor ON purchases(vendor_id);
CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(purchase_date);

CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity_grams INTEGER NOT NULL,
  rate_per_kg_cents INTEGER NOT NULL,
  line_total_cents INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_purchase_items_purch ON purchase_items(purchase_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_prod ON purchase_items(product_id);

CREATE TABLE IF NOT EXISTS vendor_payments (
  id TEXT PRIMARY KEY,
  doc_number TEXT NOT NULL UNIQUE,
  vendor_id TEXT NOT NULL REFERENCES parties(id),
  payment_date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  reference_no TEXT,
  notes TEXT,
  created_by_user_id TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vpayments_vendor ON vendor_payments(vendor_id);

CREATE TABLE IF NOT EXISTS vendor_payment_allocations (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES vendor_payments(id) ON DELETE CASCADE,
  purchase_id TEXT NOT NULL REFERENCES purchases(id),
  allocated_amount_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  doc_number TEXT NOT NULL UNIQUE,
  sale_date TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES parties(id),
  subtotal_cents INTEGER NOT NULL,
  total_expense_cents INTEGER NOT NULL DEFAULT 0,
  total_amount_cents INTEGER NOT NULL,
  received_amount_cents INTEGER NOT NULL DEFAULT 0,
  remaining_amount_cents INTEGER NOT NULL,
  payment_status TEXT NOT NULL,
  payment_method TEXT,
  notes TEXT,
  created_by_user_id TEXT NOT NULL,
  is_cancelled INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sales_doc ON sales(doc_number);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date);

CREATE TABLE IF NOT EXISTS sale_items (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity_grams INTEGER NOT NULL,
  rate_per_kg_cents INTEGER NOT NULL,
  line_total_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sale_expenses (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_receipts (
  id TEXT PRIMARY KEY,
  doc_number TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES parties(id),
  receipt_date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  reference_no TEXT,
  notes TEXT,
  created_by_user_id TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_receipt_allocations (
  id TEXT PRIMARY KEY,
  receipt_id TEXT NOT NULL REFERENCES customer_receipts(id) ON DELETE CASCADE,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  allocated_amount_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  movement_type TEXT NOT NULL,
  quantity_grams INTEGER NOT NULL,
  unit_cost_cents INTEGER NOT NULL DEFAULT 0,
  reference_doc_type TEXT,
  reference_doc_id TEXT,
  reference_doc_no TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stock_prod ON stock_movements(product_id);

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id TEXT PRIMARY KEY,
  doc_number TEXT NOT NULL UNIQUE,
  product_id TEXT NOT NULL REFERENCES products(id),
  adjustment_type TEXT NOT NULL,
  quantity_grams INTEGER NOT NULL,
  reason TEXT NOT NULL,
  adjusted_by_user_id TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shop_expenses (
  id TEXT PRIMARY KEY,
  doc_number TEXT NOT NULL UNIQUE,
  expense_date TEXT NOT NULL,
  category TEXT NOT NULL,
  custom_category TEXT,
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  is_reversed INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expense_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_custom INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS cash_ledger (
  id TEXT PRIMARY KEY,
  entry_date TEXT NOT NULL,
  direction TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  reference_type TEXT,
  reference_id TEXT,
  reference_doc_no TEXT,
  description TEXT NOT NULL,
  running_balance_cents INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cash_ledger_date ON cash_ledger(entry_date);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_outbox (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL UNIQUE,
  device_id TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  error TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_outbox_status ON sync_outbox(status);

CREATE TABLE IF NOT EXISTS sync_cursor (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  last_pulled_revision INTEGER NOT NULL DEFAULT 0,
  last_sync_at TEXT
);

CREATE TABLE IF NOT EXISTS sync_conflicts (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  conflict_reason TEXT NOT NULL,
  local_payload TEXT NOT NULL,
  remote_payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  resolved_by_user_id TEXT,
  resolution_payload TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);
`;

export async function runSQLiteMigrations(client: Client): Promise<void> {
  await client.executeMultiple(SQLITE_INIT_DDL);

  const standardCategories = [
    'Electricity',
    'Food',
    'Rent',
    'Salaries',
    'Utilities',
    'Maintenance',
    'Transport',
    'Other',
  ];

  for (const cat of standardCategories) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO expense_categories (id, name, is_custom, active) VALUES (?, ?, 0, 1)`,
      args: [`cat_${cat.toLowerCase()}`, cat],
    });
  }
}
