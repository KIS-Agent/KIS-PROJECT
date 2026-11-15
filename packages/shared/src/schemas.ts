import { z } from 'zod';
import { UserRole, PaymentMethod } from './enums.js';

export const loginSchema = z.object({
  username: z.string().min(3, 'Username must be at least 3 characters'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const firstRunSetupSchema = z.object({
  businessName: z.string().min(2, 'Business name is required'),
  adminUsername: z.string().min(3, 'Username must be at least 3 characters'),
  adminFullName: z.string().min(2, 'Full name is required'),
  adminPassword: z.string().min(8, 'Password must be at least 8 characters'),
  initialDeviceCode: z.string().min(2).max(10).default('PC01'),
  initialDeviceName: z.string().min(2).default('Main Counter PC'),
});
export type FirstRunSetupInput = z.infer<typeof firstRunSetupSchema>;

export const enrollDeviceSchema = z.object({
  deviceCode: z.string().min(2).max(10),
  deviceName: z.string().min(2),
  businessId: z.string().uuid(),
});
export type EnrollDeviceInput = z.infer<typeof enrollDeviceSchema>;

export const partySchema = z.object({
  code: z.string().min(1, 'Code is required'),
  name: z.string().min(2, 'Name is required'),
  phone: z.string().optional(),
  address: z.string().optional(),
  isVendor: z.boolean().default(false),
  isCustomer: z.boolean().default(false),
  openingPayableCents: z.number().int().nonnegative().default(0),
  openingReceivableCents: z.number().int().nonnegative().default(0),
  notes: z.string().optional(),
  active: z.boolean().default(true),
}).refine((data) => data.isVendor || data.isCustomer, {
  message: 'Party must be at least a Vendor, a Customer, or both',
  path: ['isVendor'],
});
export type PartyInput = z.infer<typeof partySchema>;

export const productSchema = z.object({
  code: z.string().min(1, 'Product code is required'),
  name: z.string().min(2, 'Product name is required'),
  sku: z.string().optional(),
  unit: z.string().default('KG'),
  openingQuantityGrams: z.number().int().nonnegative().default(0),
  openingValueCents: z.number().int().nonnegative().default(0),
  reorderThresholdGrams: z.number().int().nonnegative().optional(),
  active: z.boolean().default(true),
});
export type ProductInput = z.infer<typeof productSchema>;

export const purchaseItemSchema = z.object({
  productId: z.string().uuid(),
  quantityGrams: z.number().int().positive('Quantity must be greater than 0'),
  ratePerKgCents: z.number().int().positive('Rate must be greater than 0'),
});
export type PurchaseItemInput = z.infer<typeof purchaseItemSchema>;

export const createPurchaseSchema = z.object({
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  vendorId: z.string().uuid(),
  supplierVoucherNo: z.string().optional(),
  items: z.array(purchaseItemSchema).min(1, 'At least one product item is required'),
  initialPaymentCents: z.number().int().nonnegative().default(0),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  notes: z.string().optional(),
});
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

export const paymentAllocationSchema = z.object({
  purchaseId: z.string().uuid(),
  allocatedAmountCents: z.number().int().positive(),
});

export const vendorPaymentSchema = z.object({
  vendorId: z.string().uuid(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  amountCents: z.number().int().positive('Payment amount must be greater than 0'),
  paymentMethod: z.nativeEnum(PaymentMethod),
  referenceNo: z.string().optional(),
  notes: z.string().optional(),
  allocations: z.array(paymentAllocationSchema).optional(),
});
export type VendorPaymentInput = z.infer<typeof vendorPaymentSchema>;

export const saleItemSchema = z.object({
  productId: z.string().uuid(),
  quantityGrams: z.number().int().positive('Quantity must be greater than 0'),
  ratePerKgCents: z.number().int().positive('Rate must be greater than 0'),
});
export type SaleItemInput = z.infer<typeof saleItemSchema>;

export const saleExpenseSchema = z.object({
  description: z.string().min(1, 'Expense description is required'),
  amountCents: z.number().int().positive('Amount must be positive'),
});
export type SaleExpenseInput = z.infer<typeof saleExpenseSchema>;

export const createSaleSchema = z.object({
  saleDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  customerId: z.string().uuid(),
  items: z.array(saleItemSchema).min(1, 'At least one sale item is required'),
  expenses: z.array(saleExpenseSchema).optional().default([]),
  initialReceiptCents: z.number().int().nonnegative().default(0),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  notes: z.string().optional(),
});
export type CreateSaleInput = z.infer<typeof createSaleSchema>;

export const receiptAllocationSchema = z.object({
  saleId: z.string().uuid(),
  allocatedAmountCents: z.number().int().positive(),
});

export const customerReceiptSchema = z.object({
  customerId: z.string().uuid(),
  receiptDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  amountCents: z.number().int().positive('Receipt amount must be greater than 0'),
  paymentMethod: z.nativeEnum(PaymentMethod),
  referenceNo: z.string().optional(),
  notes: z.string().optional(),
  allocations: z.array(receiptAllocationSchema).optional(),
});
export type CustomerReceiptInput = z.infer<typeof customerReceiptSchema>;

export const shopExpenseSchema = z.object({
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  category: z.string().min(1, 'Category is required'),
  customCategory: z.string().optional(),
  description: z.string().min(2, 'Description is required'),
  amountCents: z.number().int().positive('Amount must be greater than 0'),
  paymentMethod: z.nativeEnum(PaymentMethod),
});
export type ShopExpenseInput = z.infer<typeof shopExpenseSchema>;

export const stockAdjustmentSchema = z.object({
  productId: z.string().uuid(),
  adjustmentType: z.enum(['INCREASE', 'DECREASE']),
  quantityGrams: z.number().int().positive('Adjustment quantity must be greater than 0'),
  reason: z.string().min(3, 'Reason is required'),
});
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;
