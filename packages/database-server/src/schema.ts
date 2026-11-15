import {
  pgTable,
  text,
  varchar,
  integer,
  bigint,
  bigserial,
  boolean,
  timestamp,
  jsonb,
  uuid,
} from 'drizzle-orm/pg-core';

export const registeredDevices = pgTable('registered_devices', {
  id: uuid('id').primaryKey(),
  deviceCode: varchar('device_code', { length: 20 }).notNull().unique(),
  deviceName: varchar('device_name', { length: 100 }).notNull(),
  businessId: uuid('business_id').notNull(),
  enrolledAt: timestamp('enrolled_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  isRevoked: boolean('is_revoked').notNull().default(false),
});

export const processedOperations = pgTable('processed_operations', {
  id: uuid('id').primaryKey(),
  operationId: varchar('operation_id', { length: 100 }).notNull().unique(),
  deviceId: varchar('device_id', { length: 50 }).notNull(),
  operationType: varchar('operation_type', { length: 50 }).notNull(),
  entityType: varchar('entity_type', { length: 50 }).notNull(),
  entityId: varchar('entity_id', { length: 100 }).notNull(),
  appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow(),
  resultStatus: varchar('result_status', { length: 30 }).notNull(), // 'ACCEPTED' | 'DUPLICATE' | 'CONFLICT' | 'REJECTED'
});

export const businessRevisions = pgTable('business_revisions', {
  revision: bigserial('revision', { mode: 'number' }).primaryKey(),
  committedAt: timestamp('committed_at', { withTimezone: true }).notNull().defaultNow(),
});

export const serverChangeLog = pgTable('server_change_log', {
  revision: bigserial('revision', { mode: 'number' }).primaryKey(),
  entityType: varchar('entity_type', { length: 50 }).notNull(),
  entityId: varchar('entity_id', { length: 100 }).notNull(),
  operationType: varchar('operation_type', { length: 50 }).notNull(),
  payload: jsonb('payload').notNull(),
  visibilityRole: varchar('visibility_role', { length: 20 }).notNull().default('EMPLOYEE'), // 'EMPLOYEE' (visible to all) | 'ADMIN' (admin only)
  originDeviceId: varchar('origin_device_id', { length: 50 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const parties = pgTable('parties', {
  id: uuid('id').primaryKey(),
  code: varchar('code', { length: 50 }).notNull().unique(),
  name: varchar('name', { length: 200 }).notNull(),
  phone: varchar('phone', { length: 50 }),
  address: text('address'),
  isVendor: boolean('is_vendor').notNull().default(false),
  isCustomer: boolean('is_customer').notNull().default(false),
  openingPayableCents: integer('opening_payable_cents').notNull().default(0),
  openingReceivableCents: integer('opening_receivable_cents').notNull().default(0),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const products = pgTable('products', {
  id: uuid('id').primaryKey(),
  code: varchar('code', { length: 50 }).notNull().unique(),
  name: varchar('name', { length: 200 }).notNull(),
  sku: varchar('sku', { length: 100 }),
  unit: varchar('unit', { length: 20 }).notNull().default('KG'),
  openingQuantityGrams: integer('opening_quantity_grams').notNull().default(0),
  openingValueCents: integer('opening_value_cents').notNull().default(0),
  reorderThresholdGrams: integer('reorder_threshold_grams'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const purchases = pgTable('purchases', {
  id: uuid('id').primaryKey(),
  docNumber: varchar('doc_number', { length: 50 }).notNull().unique(),
  supplierVoucherNo: varchar('supplier_voucher_no', { length: 100 }),
  purchaseDate: varchar('purchase_date', { length: 20 }).notNull(),
  vendorId: uuid('vendor_id').notNull().references(() => parties.id),
  totalAmountCents: integer('total_amount_cents').notNull(),
  paidAmountCents: integer('paid_amount_cents').notNull().default(0),
  remainingAmountCents: integer('remaining_amount_cents').notNull(),
  paymentStatus: varchar('payment_status', { length: 30 }).notNull(),
  paymentMethod: varchar('payment_method', { length: 30 }),
  notes: text('notes'),
  createdByUserId: varchar('created_by_user_id', { length: 100 }).notNull(),
  isCancelled: boolean('is_cancelled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const purchaseItems = pgTable('purchase_items', {
  id: uuid('id').primaryKey(),
  purchaseId: uuid('purchase_id').notNull().references(() => purchases.id, { onDelete: 'cascade' }),
  productId: uuid('product_id').notNull().references(() => products.id),
  quantityGrams: integer('quantity_grams').notNull(),
  ratePerKgCents: integer('rate_per_kg_cents').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

export const vendorPayments = pgTable('vendor_payments', {
  id: uuid('id').primaryKey(),
  docNumber: varchar('doc_number', { length: 50 }).notNull().unique(),
  vendorId: uuid('vendor_id').notNull().references(() => parties.id),
  paymentDate: varchar('payment_date', { length: 20 }).notNull(),
  amountCents: integer('amount_cents').notNull(),
  paymentMethod: varchar('payment_method', { length: 30 }).notNull(),
  referenceNo: varchar('reference_no', { length: 100 }),
  notes: text('notes'),
  createdByUserId: varchar('created_by_user_id', { length: 100 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const vendorPaymentAllocations = pgTable('vendor_payment_allocations', {
  id: uuid('id').primaryKey(),
  paymentId: uuid('payment_id').notNull().references(() => vendorPayments.id, { onDelete: 'cascade' }),
  purchaseId: uuid('purchase_id').notNull().references(() => purchases.id),
  allocatedAmountCents: integer('allocated_amount_cents').notNull(),
});

export const sales = pgTable('sales', {
  id: uuid('id').primaryKey(),
  docNumber: varchar('doc_number', { length: 50 }).notNull().unique(),
  saleDate: varchar('sale_date', { length: 20 }).notNull(),
  customerId: uuid('customer_id').notNull().references(() => parties.id),
  subtotalCents: integer('subtotal_cents').notNull(),
  totalExpenseCents: integer('total_expense_cents').notNull().default(0),
  totalAmountCents: integer('total_amount_cents').notNull(),
  receivedAmountCents: integer('received_amount_cents').notNull().default(0),
  remainingAmountCents: integer('remaining_amount_cents').notNull(),
  paymentStatus: varchar('payment_status', { length: 30 }).notNull(),
  paymentMethod: varchar('payment_method', { length: 30 }),
  notes: text('notes'),
  createdByUserId: varchar('created_by_user_id', { length: 100 }).notNull(),
  isCancelled: boolean('is_cancelled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const saleItems = pgTable('sale_items', {
  id: uuid('id').primaryKey(),
  saleId: uuid('sale_id').notNull().references(() => sales.id, { onDelete: 'cascade' }),
  productId: uuid('product_id').notNull().references(() => products.id),
  quantityGrams: integer('quantity_grams').notNull(),
  ratePerKgCents: integer('rate_per_kg_cents').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

export const saleExpenses = pgTable('sale_expenses', {
  id: uuid('id').primaryKey(),
  saleId: uuid('sale_id').notNull().references(() => sales.id, { onDelete: 'cascade' }),
  description: varchar('description', { length: 200 }).notNull(),
  amountCents: integer('amount_cents').notNull(),
});

export const customerReceipts = pgTable('customer_receipts', {
  id: uuid('id').primaryKey(),
  docNumber: varchar('doc_number', { length: 50 }).notNull().unique(),
  customerId: uuid('customer_id').notNull().references(() => parties.id),
  receiptDate: varchar('receipt_date', { length: 20 }).notNull(),
  amountCents: integer('amount_cents').notNull(),
  paymentMethod: varchar('payment_method', { length: 30 }).notNull(),
  referenceNo: varchar('reference_no', { length: 100 }),
  notes: text('notes'),
  createdByUserId: varchar('created_by_user_id', { length: 100 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const customerReceiptAllocations = pgTable('customer_receipt_allocations', {
  id: uuid('id').primaryKey(),
  receiptId: uuid('receipt_id').notNull().references(() => customerReceipts.id, { onDelete: 'cascade' }),
  saleId: uuid('sale_id').notNull().references(() => sales.id),
  allocatedAmountCents: integer('allocated_amount_cents').notNull(),
});

export const stockMovements = pgTable('stock_movements', {
  id: uuid('id').primaryKey(),
  productId: uuid('product_id').notNull().references(() => products.id),
  movementType: varchar('movement_type', { length: 30 }).notNull(),
  quantityGrams: integer('quantity_grams').notNull(),
  unitCostCents: integer('unit_cost_cents').notNull().default(0),
  referenceDocType: varchar('reference_doc_type', { length: 30 }),
  referenceDocId: varchar('reference_doc_id', { length: 100 }),
  referenceDocNo: varchar('reference_doc_no', { length: 50 }),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const stockAdjustments = pgTable('stock_adjustments', {
  id: uuid('id').primaryKey(),
  docNumber: varchar('doc_number', { length: 50 }).notNull().unique(),
  productId: uuid('product_id').notNull().references(() => products.id),
  adjustmentType: varchar('adjustment_type', { length: 20 }).notNull(),
  quantityGrams: integer('quantity_grams').notNull(),
  reason: text('reason').notNull(),
  adjustedByUserId: varchar('adjusted_by_user_id', { length: 100 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const shopExpenses = pgTable('shop_expenses', {
  id: uuid('id').primaryKey(),
  docNumber: varchar('doc_number', { length: 50 }).notNull().unique(),
  expenseDate: varchar('expense_date', { length: 20 }).notNull(),
  category: varchar('category', { length: 100 }).notNull(),
  customCategory: varchar('custom_category', { length: 100 }),
  description: text('description').notNull(),
  amountCents: integer('amount_cents').notNull(),
  paymentMethod: varchar('payment_method', { length: 30 }).notNull(),
  createdByUserId: varchar('created_by_user_id', { length: 100 }).notNull(),
  isReversed: boolean('is_reversed').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cashLedger = pgTable('cash_ledger', {
  id: uuid('id').primaryKey(),
  entryDate: varchar('entry_date', { length: 20 }).notNull(),
  direction: varchar('direction', { length: 10 }).notNull(), // 'IN' | 'OUT'
  amountCents: integer('amount_cents').notNull(),
  paymentMethod: varchar('payment_method', { length: 30 }).notNull(),
  referenceType: varchar('reference_type', { length: 50 }),
  referenceId: varchar('reference_id', { length: 100 }),
  referenceDocNo: varchar('reference_doc_no', { length: 50 }),
  description: text('description').notNull(),
  runningBalanceCents: integer('running_balance_cents').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
