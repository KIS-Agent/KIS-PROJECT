import { UserRole } from '@inventory/shared';

export interface RolePermissions {
  canViewDashboard: boolean;
  canViewPurchases: boolean;
  canCreatePurchase: boolean;
  canEditPurchase: boolean;
  canCancelPurchase: boolean;
  canViewAudits: boolean;
  canViewSales: boolean;
  canCreateSale: boolean;
  canCancelSale: boolean;
  canViewVendors: boolean;
  canManageVendors: boolean;
  canViewVendorBalances: boolean;
  canMakeVendorPayments: boolean;
  canViewCustomers: boolean;
  canManageCustomers: boolean;
  canViewCustomerBalances: boolean;
  canRecordCustomerReceipts: boolean;
  canViewInventory: boolean;
  canAdjustInventory: boolean;
  canViewShopExpenses: boolean;
  canCreateShopExpense: boolean;
  canViewCashbook: boolean;
  canViewFinancialReports: boolean;
  canManageEmployees: boolean;
  canManageSettings: boolean;
  canManageBackups: boolean;
  canResolveConflicts: boolean;
}

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  [UserRole.ADMIN]: {
    canViewDashboard: true,
    canViewPurchases: true,
    canCreatePurchase: true,
    canEditPurchase: true,
    canCancelPurchase: true,
    canViewAudits: true,
    canViewSales: true,
    canCreateSale: true,
    canCancelSale: true,
    canViewVendors: true,
    canManageVendors: true,
    canViewVendorBalances: true,
    canMakeVendorPayments: true,
    canViewCustomers: true,
    canManageCustomers: true,
    canViewCustomerBalances: true,
    canRecordCustomerReceipts: true,
    canViewInventory: true,
    canAdjustInventory: true,
    canViewShopExpenses: true,
    canCreateShopExpense: true,
    canViewCashbook: true,
    canViewFinancialReports: true,
    canManageEmployees: true,
    canManageSettings: true,
    canManageBackups: true,
    canResolveConflicts: true,
  },
  [UserRole.EMPLOYEE]: {
    canViewDashboard: false,
    canViewPurchases: true, // Authorized purchase history
    canCreatePurchase: true,
    canEditPurchase: true, // Staff can edit purchase file
    canCancelPurchase: false,
    canViewAudits: true, // Staff can view audit records
    canViewSales: false,
    canCreateSale: false,
    canCancelSale: false,
    canViewVendors: true, // For vendor selection in purchasing
    canManageVendors: false,
    canViewVendorBalances: true, // Allow staff to see vendor balances
    canMakeVendorPayments: false,
    canViewCustomers: false,
    canManageCustomers: false,
    canViewCustomerBalances: false,
    canRecordCustomerReceipts: false,
    canViewInventory: false,
    canAdjustInventory: false,
    canViewShopExpenses: false,
    canCreateShopExpense: false,
    canViewCashbook: false,
    canViewFinancialReports: false,
    canManageEmployees: false,
    canManageSettings: false,
    canManageBackups: false,
    canResolveConflicts: false,
  },
};

export function hasPermission(role: UserRole, permission: keyof RolePermissions): boolean {
  return Boolean(ROLE_PERMISSIONS[role]?.[permission]);
}

/**
 * Filter change-log items during sync pull to ensure employee devices NEVER receive
 * confidential business records (sales, receipts, cashbook, profits, customers, expenses).
 */
export function isEntityVisibleForRole(entityType: string, role: UserRole): boolean {
  if (role === UserRole.ADMIN) {
    return true;
  }

  // Employee only receives products, parties marked as vendors, and purchases they are allowed to see
  const allowedEmployeeEntities = [
    'product',
    'vendor',
    'party', // Note: parties synced to employee must have customer financials sanitized
    'purchase',
    'purchase_item',
    'audit_log',
  ];

  return allowedEmployeeEntities.includes(entityType.toLowerCase());
}
