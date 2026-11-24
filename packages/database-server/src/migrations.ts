import { Pool } from 'pg';

export const PG_INIT_DDL = `
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS server_users (
  id UUID PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  full_name VARCHAR(200) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS registered_devices (
  id UUID PRIMARY KEY,
  device_code VARCHAR(20) NOT NULL UNIQUE,
  device_name VARCHAR(100) NOT NULL,
  business_id UUID NOT NULL,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS processed_operations (
  id UUID PRIMARY KEY,
  operation_id VARCHAR(100) NOT NULL UNIQUE,
  device_id VARCHAR(50) NOT NULL,
  operation_type VARCHAR(50) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  result_status VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS business_revisions (
  revision BIGSERIAL PRIMARY KEY,
  committed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS server_change_log (
  revision BIGSERIAL PRIMARY KEY,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  operation_type VARCHAR(50) NOT NULL,
  payload JSONB NOT NULL,
  visibility_role VARCHAR(20) NOT NULL DEFAULT 'EMPLOYEE',
  origin_device_id VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_change_log_rev ON server_change_log(revision);
CREATE INDEX IF NOT EXISTS idx_change_log_vis ON server_change_log(visibility_role);

CREATE TABLE IF NOT EXISTS parties (
  id UUID PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  phone VARCHAR(50),
  address TEXT,
  is_vendor BOOLEAN NOT NULL DEFAULT FALSE,
  is_customer BOOLEAN NOT NULL DEFAULT FALSE,
  opening_payable_cents INTEGER NOT NULL DEFAULT 0,
  opening_receivable_cents INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  sku VARCHAR(100),
  unit VARCHAR(20) NOT NULL DEFAULT 'KG',
  opening_quantity_grams INTEGER NOT NULL DEFAULT 0,
  opening_value_cents INTEGER NOT NULL DEFAULT 0,
  reorder_threshold_grams INTEGER,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchases (
  id UUID PRIMARY KEY,
  doc_number VARCHAR(50) NOT NULL UNIQUE,
  supplier_voucher_no VARCHAR(100),
  purchase_date VARCHAR(20) NOT NULL,
  vendor_id UUID NOT NULL REFERENCES parties(id),
  total_amount_cents INTEGER NOT NULL,
  paid_amount_cents INTEGER NOT NULL DEFAULT 0,
  remaining_amount_cents INTEGER NOT NULL,
  payment_status VARCHAR(30) NOT NULL,
  payment_method VARCHAR(30),
  notes TEXT,
  created_by_user_id VARCHAR(100) NOT NULL,
  is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id UUID PRIMARY KEY,
  purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity_grams INTEGER NOT NULL,
  rate_per_kg_cents INTEGER NOT NULL,
  line_total_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vendor_payments (
  id UUID PRIMARY KEY,
  doc_number VARCHAR(50) NOT NULL UNIQUE,
  vendor_id UUID NOT NULL REFERENCES parties(id),
  payment_date VARCHAR(20) NOT NULL,
  amount_cents INTEGER NOT NULL,
  payment_method VARCHAR(30) NOT NULL,
  reference_no VARCHAR(100),
  notes TEXT,
  created_by_user_id VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_payment_allocations (
  id UUID PRIMARY KEY,
  payment_id UUID NOT NULL REFERENCES vendor_payments(id) ON DELETE CASCADE,
  purchase_id UUID NOT NULL REFERENCES purchases(id),
  allocated_amount_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY,
  doc_number VARCHAR(50) NOT NULL UNIQUE,
  sale_date VARCHAR(20) NOT NULL,
  customer_id UUID NOT NULL REFERENCES parties(id),
  subtotal_cents INTEGER NOT NULL,
  total_expense_cents INTEGER NOT NULL DEFAULT 0,
  total_amount_cents INTEGER NOT NULL,
  received_amount_cents INTEGER NOT NULL DEFAULT 0,
  remaining_amount_cents INTEGER NOT NULL,
  payment_status VARCHAR(30) NOT NULL,
  payment_method VARCHAR(30),
  notes TEXT,
  created_by_user_id VARCHAR(100) NOT NULL,
  is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sale_items (
  id UUID PRIMARY KEY,
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity_grams INTEGER NOT NULL,
  rate_per_kg_cents INTEGER NOT NULL,
  line_total_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sale_expenses (
  id UUID PRIMARY KEY,
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  description VARCHAR(200) NOT NULL,
  amount_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_receipts (
  id UUID PRIMARY KEY,
  doc_number VARCHAR(50) NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES parties(id),
  receipt_date VARCHAR(20) NOT NULL,
  amount_cents INTEGER NOT NULL,
  payment_method VARCHAR(30) NOT NULL,
  reference_no VARCHAR(100),
  notes TEXT,
  created_by_user_id VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_receipt_allocations (
  id UUID PRIMARY KEY,
  receipt_id UUID NOT NULL REFERENCES customer_receipts(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES sales(id),
  allocated_amount_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES products(id),
  movement_type VARCHAR(30) NOT NULL,
  quantity_grams INTEGER NOT NULL,
  unit_cost_cents INTEGER NOT NULL DEFAULT 0,
  reference_doc_type VARCHAR(30),
  reference_doc_id VARCHAR(100),
  reference_doc_no VARCHAR(50),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id UUID PRIMARY KEY,
  doc_number VARCHAR(50) NOT NULL UNIQUE,
  product_id UUID NOT NULL REFERENCES products(id),
  adjustment_type VARCHAR(20) NOT NULL,
  quantity_grams INTEGER NOT NULL,
  reason TEXT NOT NULL,
  adjusted_by_user_id VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shop_expenses (
  id UUID PRIMARY KEY,
  doc_number VARCHAR(50) NOT NULL UNIQUE,
  expense_date VARCHAR(20) NOT NULL,
  category VARCHAR(100) NOT NULL,
  custom_category VARCHAR(100),
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  payment_method VARCHAR(30) NOT NULL,
  created_by_user_id VARCHAR(100) NOT NULL,
  is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cash_ledger (
  id UUID PRIMARY KEY,
  entry_date VARCHAR(20) NOT NULL,
  direction VARCHAR(10) NOT NULL,
  amount_cents INTEGER NOT NULL,
  payment_method VARCHAR(30) NOT NULL,
  reference_type VARCHAR(50),
  reference_id VARCHAR(100),
  reference_doc_no VARCHAR(50),
  description TEXT NOT NULL,
  running_balance_cents INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export async function runPostgresMigrations(pool: Pool): Promise<void> {
  await pool.query(PG_INIT_DDL);
}
