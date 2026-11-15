import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const localSettings = sqliteTable('local_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull(), // 'ADMIN' | 'EMPLOYEE'
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  offlineAccessUntil: text('offline_access_until'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const devices = sqliteTable('devices', {
  id: text('id').primaryKey(),
  deviceCode: text('device_code').notNull().unique(),
  deviceName: text('device_name').notNull(),
  businessId: text('business_id').notNull(),
  apiUrl: text('api_url').notNull(),
  enrolledAt: text('enrolled_at').notNull(),
  lastSyncAt: text('last_sync_at'),
  isRevoked: integer('is_revoked', { mode: 'boolean' }).notNull().default(false),
});

export const parties = sqliteTable('parties', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  phone: text('phone'),
  address: text('address'),
  isVendor: integer('is_vendor', { mode: 'boolean' }).notNull().default(false),
  isCustomer: integer('is_customer', { mode: 'boolean' }).notNull().default(false),
  openingPayableCents: integer('opening_payable_cents').notNull().default(0),
  openingReceivableCents: integer('opening_receivable_cents').notNull().default(0),
  notes: text('notes'),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  sku: text('sku'),
  unit: text('unit').notNull().default('KG'),
  openingQuantityGrams: integer('opening_quantity_grams').notNull().default(0),
  openingValueCents: integer('opening_value_cents').notNull().default(0),
  reorderThresholdGrams: integer('reorder_threshold_grams'),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const purchases = sqliteTable('purchases', {
  id: text('id').primaryKey(),
  docNumber: text('doc_number').notNull().unique(),
  supplierVoucherNo: text('supplier_voucher_no'),
  purchaseDate: text('purchase_date').notNull(),
  vendorId: text('vendor_id').notNull().references(() => parties.id),
  totalAmountCents: integer('total_amount_cents').notNull(),
  paidAmountCents: integer('paid_amount_cents').notNull().default(0),
  remainingAmountCents: integer('remaining_amount_cents').notNull(),
  paymentStatus: text('payment_status').notNull(), // 'UNPAID' | 'PARTIALLY_PAID' | 'PAID'
  paymentMethod: text('payment_method'),
  notes: text('notes'),
  createdByUserId: text('created_by_user_id').notNull(),
  isCancelled: integer('is_cancelled', { mode: 'boolean' }).notNull().default(false),
  syncStatus: text('sync_status').notNull().default('PENDING'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const purchaseItems = sqliteTable('purchase_items', {
  id: text('id').primaryKey(),
  purchaseId: text('purchase_id').notNull().references(() => purchases.id),
  productId: text('product_id').notNull().references(() => products.id),
  quantityGrams: integer('quantity_grams').notNull(),
  ratePerKgCents: integer('rate_per_kg_cents').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

export const vendorPayments = sqliteTable('vendor_payments', {
  id: text('id').primaryKey(),
  docNumber: text('doc_number').notNull().unique(),
  vendorId: text('vendor_id').notNull().references(() => parties.id),
  paymentDate: text('payment_date').notNull(),
  amountCents: integer('amount_cents').notNull(),
  paymentMethod: text('payment_method').notNull(),
  referenceNo: text('reference_no'),
  notes: text('notes'),
  createdByUserId: text('created_by_user_id').notNull(),
  syncStatus: text('sync_status').notNull().default('PENDING'),
  createdAt: text('created_at').notNull(),
});

export const vendorPaymentAllocations = sqliteTable('vendor_payment_allocations', {
  id: text('id').primaryKey(),
  paymentId: text('payment_id').notNull().references(() => vendorPayments.id),
  purchaseId: text('purchase_id').notNull().references(() => purchases.id),
  allocatedAmountCents: integer('allocated_amount_cents').notNull(),
});

export const sales = sqliteTable('sales', {
  id: text('id').primaryKey(),
  docNumber: text('doc_number').notNull().unique(),
  saleDate: text('sale_date').notNull(),
  customerId: text('customer_id').notNull().references(() => parties.id),
  subtotalCents: integer('subtotal_cents').notNull(),
  totalExpenseCents: integer('total_expense_cents').notNull().default(0),
  totalAmountCents: integer('total_amount_cents').notNull(),
  receivedAmountCents: integer('received_amount_cents').notNull().default(0),
  remainingAmountCents: integer('remaining_amount_cents').notNull(),
  paymentStatus: text('payment_status').notNull(),
  paymentMethod: text('payment_method'),
  notes: text('notes'),
  createdByUserId: text('created_by_user_id').notNull(),
  isCancelled: integer('is_cancelled', { mode: 'boolean' }).notNull().default(false),
  syncStatus: text('sync_status').notNull().default('PENDING'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const saleItems = sqliteTable('sale_items', {
  id: text('id').primaryKey(),
  saleId: text('sale_id').notNull().references(() => sales.id),
  productId: text('product_id').notNull().references(() => products.id),
  quantityGrams: integer('quantity_grams').notNull(),
  ratePerKgCents: integer('rate_per_kg_cents').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

export const saleExpenses = sqliteTable('sale_expenses', {
  id: text('id').primaryKey(),
  saleId: text('sale_id').notNull().references(() => sales.id),
  description: text('description').notNull(),
  amountCents: integer('amount_cents').notNull(),
});

export const customerReceipts = sqliteTable('customer_receipts', {
  id: text('id').primaryKey(),
  docNumber: text('doc_number').notNull().unique(),
  customerId: text('customer_id').notNull().references(() => parties.id),
  receiptDate: text('receipt_date').notNull(),
  amountCents: integer('amount_cents').notNull(),
  paymentMethod: text('payment_method').notNull(),
  referenceNo: text('reference_no'),
  notes: text('notes'),
  createdByUserId: text('created_by_user_id').notNull(),
  syncStatus: text('sync_status').notNull().default('PENDING'),
  createdAt: text('created_at').notNull(),
});

export const customerReceiptAllocations = sqliteTable('customer_receipt_allocations', {
  id: text('id').primaryKey(),
  receiptId: text('receipt_id').notNull().references(() => customerReceipts.id),
  saleId: text('sale_id').notNull().references(() => sales.id),
  allocatedAmountCents: integer('allocated_amount_cents').notNull(),
});

export const stockMovements = sqliteTable('stock_movements', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull().references(() => products.id),
  movementType: text('movement_type').notNull(), // 'OPENING', 'PURCHASE', 'SALE', 'PURCHASE_RETURN', 'SALE_RETURN', 'ADJUSTMENT'
  quantityGrams: integer('quantity_grams').notNull(),
  unitCostCents: integer('unit_cost_cents').notNull().default(0),
  referenceDocType: text('reference_doc_type'),
  referenceDocId: text('reference_doc_id'),
  referenceDocNo: text('reference_doc_no'),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
});

export const stockAdjustments = sqliteTable('stock_adjustments', {
  id: text('id').primaryKey(),
  docNumber: text('doc_number').notNull().unique(),
  productId: text('product_id').notNull().references(() => products.id),
  adjustmentType: text('adjustment_type').notNull(), // 'INCREASE' | 'DECREASE'
  quantityGrams: integer('quantity_grams').notNull(),
  reason: text('reason').notNull(),
  adjustedByUserId: text('adjusted_by_user_id').notNull(),
  syncStatus: text('sync_status').notNull().default('PENDING'),
  createdAt: text('created_at').notNull(),
});

export const shopExpenses = sqliteTable('shop_expenses', {
  id: text('id').primaryKey(),
  docNumber: text('doc_number').notNull().unique(),
  expenseDate: text('expense_date').notNull(),
  category: text('category').notNull(),
  customCategory: text('custom_category'),
  description: text('description').notNull(),
  amountCents: integer('amount_cents').notNull(),
  paymentMethod: text('payment_method').notNull(),
  createdByUserId: text('created_by_user_id').notNull(),
  isReversed: integer('is_reversed', { mode: 'boolean' }).notNull().default(false),
  syncStatus: text('sync_status').notNull().default('PENDING'),
  createdAt: text('created_at').notNull(),
});

export const expenseCategories = sqliteTable('expense_categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
});

export const cashLedger = sqliteTable('cash_ledger', {
  id: text('id').primaryKey(),
  entryDate: text('entry_date').notNull(),
  direction: text('direction').notNull(), // 'IN' | 'OUT'
  amountCents: integer('amount_cents').notNull(),
  paymentMethod: text('payment_method').notNull(),
  referenceType: text('reference_type'),
  referenceId: text('reference_id'),
  referenceDocNo: text('reference_doc_no'),
  description: text('description').notNull(),
  runningBalanceCents: integer('running_balance_cents').notNull(),
  createdAt: text('created_at').notNull(),
});

export const auditLogs = sqliteTable('audit_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: text('details'),
  createdAt: text('created_at').notNull(),
});

export const syncOutbox = sqliteTable('sync_outbox', {
  id: text('id').primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  deviceId: text('device_id').notNull(),
  operationType: text('operation_type').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  payload: text('payload').notNull(), // JSON
  attempts: integer('attempts').notNull().default(0),
  lastAttemptAt: text('last_attempt_at'),
  status: text('status').notNull().default('PENDING'),
  error: text('error'),
  createdAt: text('created_at').notNull(),
});

export const syncCursor = sqliteTable('sync_cursor', {
  id: text('id').primaryKey(),
  deviceId: text('device_id').notNull(),
  lastPulledRevision: integer('last_pulled_revision').notNull().default(0),
  lastSyncAt: text('last_sync_at'),
});

export const syncConflicts = sqliteTable('sync_conflicts', {
  id: text('id').primaryKey(),
  operationId: text('operation_id').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  conflictReason: text('conflict_reason').notNull(),
  localPayload: text('local_payload').notNull(), // JSON
  remotePayload: text('remote_payload').notNull(), // JSON
  status: text('status').notNull().default('OPEN'),
  resolvedByUserId: text('resolved_by_user_id'),
  resolutionPayload: text('resolution_payload'), // JSON
  createdAt: text('created_at').notNull(),
  resolvedAt: text('resolved_at'),
});
