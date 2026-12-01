import { contextBridge, ipcRenderer } from 'electron';

export const electronAPI = {
  // Auth
  login: (credentials: any) => ipcRenderer.invoke('auth:login', credentials),
  logout: () => ipcRenderer.invoke('auth:logout'),
  getCurrentUser: () => ipcRenderer.invoke('auth:getCurrentUser'),
  setupFirstRun: (input: any) => ipcRenderer.invoke('auth:setupFirstRun', input),

  // Parties (Vendors / Customers)
  createParty: (input: any) => ipcRenderer.invoke('parties:create', input),
  updateParty: (id: string, input: any) => ipcRenderer.invoke('parties:update', { id, input }),
  listParties: (options?: any) => ipcRenderer.invoke('parties:list', options),
  getPartyById: (id: string) => ipcRenderer.invoke('parties:getById', id),
  getVendorSummary: (vendorId: string) => ipcRenderer.invoke('parties:getVendorSummary', vendorId),
  getCustomerSummary: (customerId: string) => ipcRenderer.invoke('parties:getCustomerSummary', customerId),
  getVendorStatement: (vendorId: string) => ipcRenderer.invoke('parties:getVendorStatement', vendorId),

  // Products
  createProduct: (input: any) => ipcRenderer.invoke('products:create', input),
  updateProduct: (id: string, input: any) => ipcRenderer.invoke('products:update', { id, input }),
  listProducts: (options?: any) => ipcRenderer.invoke('products:list', options),
  getProductById: (id: string) => ipcRenderer.invoke('products:getById', id),
  getProductStockSummary: (productId: string) => ipcRenderer.invoke('products:getStockSummary', productId),
  listAllStockSummaries: () => ipcRenderer.invoke('products:listStockSummaries'),

  // Purchases
  createPurchase: (input: any) => ipcRenderer.invoke('purchases:create', input),
  updatePurchase: (id: string, input: any) => ipcRenderer.invoke('purchases:update', { id, input }),
  listPurchases: (options?: any) => ipcRenderer.invoke('purchases:list', options),
  getPurchaseById: (id: string) => ipcRenderer.invoke('purchases:getById', id),
  cancelPurchase: (id: string) => ipcRenderer.invoke('purchases:cancel', id),

  // Audit Logs (Immutable ledger)
  listAuditLogs: (options?: any) => ipcRenderer.invoke('audits:list', options),

  // Vendor Payments
  recordPayment: (input: any) => ipcRenderer.invoke('payments:record', input),
  listPayments: (options?: any) => ipcRenderer.invoke('payments:list', options),
  getPaymentById: (id: string) => ipcRenderer.invoke('payments:getById', id),

  // Sales
  createSale: (input: any) => ipcRenderer.invoke('sales:create', input),
  listSales: (options?: any) => ipcRenderer.invoke('sales:list', options),
  getSaleById: (id: string) => ipcRenderer.invoke('sales:getById', id),
  cancelSale: (id: string) => ipcRenderer.invoke('sales:cancel', id),

  // Customer Receipts
  recordReceipt: (input: any) => ipcRenderer.invoke('receipts:record', input),
  listReceipts: (options?: any) => ipcRenderer.invoke('receipts:list', options),
  getReceiptById: (id: string) => ipcRenderer.invoke('receipts:getById', id),
  updateReceipt: (id: string, input: any) => ipcRenderer.invoke('receipts:update', { id, input }),
  deleteReceipt: (id: string) => ipcRenderer.invoke('receipts:delete', { id }),

  // Expenses
  createExpense: (input: any) => ipcRenderer.invoke('expenses:create', input),
  listExpenses: (options?: any) => ipcRenderer.invoke('expenses:list', options),
  reverseExpense: (id: string, reason: string) => ipcRenderer.invoke('expenses:reverse', { id, reason }),
  listCategories: () => ipcRenderer.invoke('expenses:listCategories'),
  addCategory: (name: string) => ipcRenderer.invoke('expenses:addCategory', name),

  // Stock
  recordAdjustment: (input: any) => ipcRenderer.invoke('stock:recordAdjustment', input),
  listStockMovements: (options?: any) => ipcRenderer.invoke('stock:listMovements', options),

  // Reports
  getCashbook: (options?: any) => ipcRenderer.invoke('reports:getCashbook', options),
  getFinancialSummary: (startDate: string, endDate: string) =>
    ipcRenderer.invoke('reports:getFinancialSummary', { startDate, endDate }),
  getMonthlyReport: (year: number) => ipcRenderer.invoke('reports:getMonthlyReport', year),
  getTransactionReport: (startDate: string, endDate: string) =>
    ipcRenderer.invoke('reports:getTransactionReport', { startDate, endDate }),

  // Sync & Conflicts
  getSyncStatus: () => ipcRenderer.invoke('sync:getStatus'),
  triggerSync: () => ipcRenderer.invoke('sync:trigger'),
  listConflicts: () => ipcRenderer.invoke('sync:listConflicts'),
  resolveConflict: (conflictId: string, status: string, payload?: any) =>
    ipcRenderer.invoke('sync:resolveConflict', { conflictId, status, payload }),
  onSyncStatusChange: (callback: (state: any) => void) => {
    const subscription = (_event: any, value: any) => callback(value);
    ipcRenderer.on('sync:status-changed', subscription);
    return () => {
      ipcRenderer.removeListener('sync:status-changed', subscription);
    };
  },

  // Employees
  listEmployees: () => ipcRenderer.invoke('employees:list'),
  createEmployee: (data: any) => ipcRenderer.invoke('employees:create', data),
  updateEmployee: (data: any) => ipcRenderer.invoke('employees:update', data),
  deleteEmployee: (id: string) => ipcRenderer.invoke('employees:delete', { id }),

  // Backups
  createBackup: () => ipcRenderer.invoke('backups:create'),
  listBackups: () => ipcRenderer.invoke('backups:list'),
  canRestoreSafely: () => ipcRenderer.invoke('backups:canRestoreSafely'),
  restoreBackup: (filepath: string) => ipcRenderer.invoke('backups:restore', filepath),

  // System & Devices
  getDeviceInfo: () => ipcRenderer.invoke('system:getDeviceInfo'),
  setApiUrl: (url: string) => ipcRenderer.invoke('system:setApiUrl', url),
  listDevices: () => ipcRenderer.invoke('devices:list'),
  revokeDevice: (id: string) => ipcRenderer.invoke('devices:revoke', id),
  restoreDevice: (id: string) => ipcRenderer.invoke('devices:restore', id),

  // Backend readiness
  onBackendReady: (callback: () => void) => {
    ipcRenderer.on('backend:ready', () => callback());
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
