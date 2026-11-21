import {
  UserRole,
  PaymentMethod,
  PaymentStatus,
  DocumentType,
  SyncStatus,
  OperationType,
  MovementType,
  ConflictStatus,
} from './enums.js';

export interface User {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Device {
  id: string;
  deviceCode: string;
  deviceName: string;
  businessId: string;
  enrolledAt: string;
  lastSeenAt: string;
  isRevoked: boolean;
}

export interface Party {
  id: string;
  code: string;
  name: string;
  phone?: string;
  address?: string;
  isVendor: boolean;
  isCustomer: boolean;
  openingPayableCents: number; // what we owe them
  openingReceivableCents: number; // what they owe us
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  sku?: string;
  unit: string; // 'KG'
  openingQuantityGrams: number;
  openingValueCents: number;
  reorderThresholdGrams?: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItem {
  id: string;
  purchaseId: string;
  productId: string;
  productName?: string;
  quantityGrams: number;
  ratePerKgCents: number;
  lineTotalCents: number;
}

export interface Purchase {
  id: string;
  docNumber: string;
  supplierVoucherNo?: string;
  purchaseDate: string; // ISO date YYYY-MM-DD
  vendorId: string;
  vendorName?: string;
  totalAmountCents: number;
  paidAmountCents: number;
  remainingAmountCents: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod;
  notes?: string;
  createdByUserId: string;
  isCancelled: boolean;
  syncStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
  items?: PurchaseItem[];
}

export interface VendorPaymentAllocation {
  id: string;
  paymentId: string;
  purchaseId: string;
  purchaseDocNo?: string;
  allocatedAmountCents: number;
}

export interface VendorPayment {
  id: string;
  docNumber: string;
  vendorId: string;
  vendorName?: string;
  paymentDate: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  referenceNo?: string;
  notes?: string;
  createdByUserId: string;
  syncStatus: SyncStatus;
  createdAt: string;
  allocations?: VendorPaymentAllocation[];
}

export interface SaleItem {
  id: string;
  saleId: string;
  productId: string;
  productName?: string;
  quantityGrams: number;
  ratePerKgCents: number;
  lineTotalCents: number;
}

export interface SaleExpense {
  id: string;
  saleId: string;
  description: string;
  amountCents: number;
}

export interface Sale {
  id: string;
  docNumber: string;
  saleDate: string;
  customerId: string;
  customerName?: string;
  subtotalCents: number;
  totalExpenseCents: number;
  totalAmountCents: number;
  receivedAmountCents: number;
  remainingAmountCents: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod;
  notes?: string;
  createdByUserId: string;
  isCancelled: boolean;
  syncStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
  items?: SaleItem[];
  expenses?: SaleExpense[];
}

export interface CustomerReceiptAllocation {
  id: string;
  receiptId: string;
  saleId: string;
  saleDocNo?: string;
  allocatedAmountCents: number;
}

export interface CustomerReceipt {
  id: string;
  docNumber: string;
  customerId: string;
  customerName?: string;
  receiptDate: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  referenceNo?: string;
  notes?: string;
  createdByUserId: string;
  syncStatus: SyncStatus;
  createdAt: string;
  allocations?: CustomerReceiptAllocation[];
}

export interface StockMovement {
  id: string;
  productId: string;
  movementType: MovementType;
  quantityGrams: number; // positive for addition, negative for reduction
  unitCostCents: number;
  referenceDocType?: DocumentType;
  referenceDocId?: string;
  referenceDocNo?: string;
  notes?: string;
  createdAt: string;
}

export interface StockAdjustment {
  id: string;
  docNumber: string;
  productId: string;
  adjustmentType: 'INCREASE' | 'DECREASE';
  quantityGrams: number;
  reason: string;
  adjustedByUserId: string;
  syncStatus: SyncStatus;
  createdAt: string;
}

export interface ShopExpense {
  id: string;
  docNumber: string;
  expenseDate: string;
  category: string;
  customCategory?: string;
  description: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  createdByUserId: string;
  isReversed: boolean;
  syncStatus: SyncStatus;
  createdAt: string;
}

export interface CashLedgerEntry {
  id: string;
  entryDate: string;
  direction: 'IN' | 'OUT';
  amountCents: number;
  paymentMethod: PaymentMethod;
  referenceType?: string;
  referenceId?: string;
  referenceDocNo?: string;
  description: string;
  runningBalanceCents: number;
  createdAt: string;
}

export interface OutboxOperation {
  id: string;
  operationId: string;
  deviceId: string;
  operationType: OperationType;
  entityType: string;
  entityId: string;
  payload: any;
  attempts: number;
  lastAttemptAt?: string;
  status: SyncStatus;
  error?: string;
  createdAt: string;
}

export interface SyncCursor {
  id: string;
  deviceId: string;
  lastPulledRevision: number;
  lastSyncAt: string;
}

export interface SyncConflict {
  id: string;
  operationId: string;
  entityType: string;
  entityId: string;
  conflictReason: string;
  localPayload: any;
  remotePayload: any;
  status: ConflictStatus;
  resolvedByUserId?: string;
  resolutionPayload?: any;
  createdAt: string;
  resolvedAt?: string;
}

export interface ProductStockSummary {
  productId: string;
  productName: string;
  sku?: string;
  unit: string;
  openingQuantityGrams: number;
  purchasedQuantityGrams: number;
  soldQuantityGrams: number;
  returnedQuantityGrams: number;
  adjustedQuantityGrams: number;
  currentStockGrams: number;
  averageAcquisitionCostCents: number;
  estimatedValuationCents: number;
  reorderThresholdGrams?: number;
  isLowStock: boolean;
}

export interface VendorAccountSummary {
  vendorId: string;
  vendorName: string;
  phone?: string;
  openingPayableCents: number;
  totalPurchasesCents: number;
  totalPaymentsCents: number;
  remainingPayableCents: number;
  advanceCents: number;
}

export interface CustomerAccountSummary {
  customerId: string;
  customerName: string;
  phone?: string;
  openingReceivableCents: number;
  totalSalesCents: number;
  totalReceiptsCents: number;
  remainingReceivableCents: number;
  advanceCents: number;
}

export interface AuditLogChange {
  field: string;
  fieldLabel: string;
  before: any;
  after: any;
  unit?: string;
}

export interface AuditLogDetails {
  username?: string;
  userFullName?: string;
  userRole?: string;
  summary?: string;
  reason?: string;
  entityName?: string;
  vendorName?: string;
  docNumber?: string;
  changes?: AuditLogChange[];
  before?: any;
  after?: any;
}

export interface AuditLog {
  id: string;
  userId?: string;
  username?: string;
  userFullName?: string;
  userRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: AuditLogDetails;
  createdAt: string;
}

export interface UpdatePurchaseInput {
  vendorId?: string;
  supplierVoucherNo?: string;
  purchaseDate: string;
  notes?: string;
  items: Array<{
    productId: string;
    quantityGrams: number;
    ratePerKgCents: number;
  }>;
  reason?: string;
}

export interface FinancialSummary {
  periodStart: string;
  periodEnd: string;
  openingCashCents: number;
  cashReceivedCents: number;
  cashPaidCents: number;
  closingCashCents: number;
  totalPurchasesCents: number;
  totalSalesCents: number;
  costOfGoodsSoldCents: number;
  grossProfitCents: number;
  operatingExpensesCents: number;
  netProfitCents: number;
  totalPayablesCents: number;
  totalReceivablesCents: number;
  totalStockValuationCents: number;
}
