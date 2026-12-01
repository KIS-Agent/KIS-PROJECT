import { ipcMain, BrowserWindow } from 'electron';
import {
  User,
  UserRole,
  PartyInput,
  ProductInput,
  CreatePurchaseInput,
  VendorPaymentInput,
  CreateSaleInput,
  CustomerReceiptInput,
  ShopExpenseInput,
  StockAdjustmentInput,
  ConflictStatus,
} from '@inventory/shared';
import { hasPermission } from '@inventory/business-rules';
import {
  PartiesRepository,
  ProductsRepository,
  PurchasesRepository,
  PaymentsRepository,
  SalesRepository,
  ReceiptsRepository,
  ExpensesRepository,
  StockRepository,
  ReportsRepository,
  SyncRepository,
  UsersRepository,
  AuditRepository,
} from '@inventory/database-local';
import { DesktopSyncWorker, SyncWorkerState } from './sync-worker.js';
import { BackupManager } from './backup-manager.js';
import { DeviceConfigStore } from './device-config.js';

export interface AppRepositories {
  parties: PartiesRepository;
  products: ProductsRepository;
  purchases: PurchasesRepository;
  payments: PaymentsRepository;
  sales: SalesRepository;
  receipts: ReceiptsRepository;
  expenses: ExpensesRepository;
  stock: StockRepository;
  reports: ReportsRepository;
  sync: SyncRepository;
  users: UsersRepository;
  audit: AuditRepository;
}

export function registerIpcHandlers(
  repos: AppRepositories,
  syncWorker: DesktopSyncWorker,
  backupManager: BackupManager,
  deviceConfig: DeviceConfigStore,
  mainWindow: BrowserWindow
): void {
  const deviceCode = deviceConfig.getDeviceCode();
  const deviceName = deviceConfig.getDeviceName();
  let currentUser: User | null = null;

  // Broadcast sync updates to the renderer
  syncWorker.onStatusChange((state: SyncWorkerState) => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('sync:status-changed', state);
    }
  });

  function requireUser(): User {
    if (!currentUser) {
      throw new Error('Not authenticated');
    }
    return currentUser;
  }

  function requireAdmin(): User {
    const user = requireUser();
    if (user.role !== UserRole.ADMIN) {
      throw new Error('Access denied: Administrator role required');
    }
    return user;
  }

  // --- Auth Handlers ---
  ipcMain.handle('auth:login', async (_e, { username, password }) => {
    const state = syncWorker.getState();
    let user: User | null = null;

    // 1. Try online authentication first when API URL is configured
    if (state.apiUrl) {
      try {
        const res = await fetch(`${state.apiUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, deviceCode, deviceName }),
        });

        if (res.status === 403) {
          const errData: any = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'This device has been revoked by the administrator');
        }

        if (res.status === 401) {
          throw new Error('Invalid username or password');
        }

        if (res.ok) {
          const data: any = await res.json();
          if (data.token) {
            deviceConfig.setToken(data.token);
            syncWorker.setToken(data.token);
          }
          // Ensure local SQLite user exists for offline fallback
          user = await repos.users.authenticateOffline(username, password);
          if (!user) {
            user = await repos.users.createUser(
              data.user.username,
              data.user.fullName,
              password,
              data.user.role
            );
          }
        }
      } catch (err: any) {
        if (
          err?.message === 'Invalid username or password' ||
          err?.message?.includes('revoked')
        ) {
          throw err;
        }
        console.warn('[auth:login] Central server unreachable, falling back to offline auth:', err?.message);
      }
    }

    // 2. Offline fallback if central server was unreachable
    if (!user) {
      user = await repos.users.authenticateOffline(username, password);
    }

    if (!user) {
      throw new Error('Invalid username or password');
    }

    currentUser = user;

    // Restore stored token if offline login succeeded and we have a previously saved token
    if (!syncWorker.getState().token) {
      const savedToken = deviceConfig.getToken();
      if (savedToken) {
        syncWorker.setToken(savedToken);
      }
    }

    // Trigger immediate sync cycle in the background
    syncWorker.runSyncCycle().catch(() => {});

    return user;
  });

  ipcMain.handle('auth:logout', async () => {
    currentUser = null;
    syncWorker.setToken(undefined);
    deviceConfig.setToken(undefined);
    return true;
  });

  ipcMain.handle('auth:getCurrentUser', async () => {
    return currentUser;
  });

  ipcMain.handle('auth:setupFirstRun', async (_e, input) => {
    const userCount = await repos.users.countUsers();
    if (userCount > 0) {
      throw new Error('System is already configured. First-run setup cannot be repeated.');
    }

    // 1. Create local administrator
    const admin = await repos.users.createUser(
      input.adminUsername,
      input.adminFullName,
      input.adminPassword,
      UserRole.ADMIN
    );

    // 2. Attempt online setup if central server is reachable
    const state = syncWorker.getState();
    if (state.apiUrl) {
      try {
        const res = await fetch(`${state.apiUrl}/api/v1/auth/setup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...input,
            initialDeviceCode: deviceCode,
            initialDeviceName: input.initialDeviceName || deviceName,
          }),
        });
        if (res.ok) {
          const data: any = await res.json();
          if (data.token) {
            deviceConfig.setToken(data.token);
            syncWorker.setToken(data.token);
          }
        }
      } catch (onlineErr) {
        console.warn('Central server setup skipped or offline:', onlineErr);
      }
    }

    currentUser = admin;
    return admin;
  });

  // --- Parties Handlers (Vendors & Customers) ---
  ipcMain.handle('parties:create', async (_e, input: PartyInput) => {
    requireUser();
    const res = await repos.parties.createParty(input, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('parties:update', async (_e, { id, input }) => {
    requireUser();
    const res = await repos.parties.updateParty(id, input, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('parties:list', async (_e, options) => {
    const user = requireUser();
    // If employee, only allow listing vendors!
    if (user.role === UserRole.EMPLOYEE) {
      return await repos.parties.listParties({ ...options, isVendor: true, isCustomer: false });
    }
    return await repos.parties.listParties(options);
  });

  ipcMain.handle('parties:getById', async (_e, id: string) => {
    requireUser();
    return await repos.parties.getPartyById(id);
  });

  ipcMain.handle('parties:getVendorSummary', async (_e, vendorId: string) => {
    requireAdmin();
    return await repos.parties.getVendorSummary(vendorId);
  });

  ipcMain.handle('parties:getCustomerSummary', async (_e, customerId: string) => {
    requireAdmin();
    return await repos.parties.getCustomerSummary(customerId);
  });

  ipcMain.handle('parties:getVendorStatement', async (_e, vendorId: string) => {
    requireAdmin();
    return await repos.parties.getVendorRunningStatement(vendorId);
  });

  // --- Products Handlers ---
  ipcMain.handle('products:create', async (_e, input: ProductInput) => {
    requireUser();
    const res = await repos.products.createProduct(input, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('products:update', async (_e, { id, input }) => {
    requireAdmin();
    const res = await repos.products.updateProduct(id, input, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('products:list', async (_e, options) => {
    requireUser();
    return await repos.products.listProducts(options);
  });

  ipcMain.handle('products:getById', async (_e, id: string) => {
    requireUser();
    return await repos.products.getProductById(id);
  });

  ipcMain.handle('products:getStockSummary', async (_e, productId: string) => {
    requireAdmin();
    return await repos.products.getProductStockSummary(productId);
  });

  ipcMain.handle('products:listStockSummaries', async () => {
    requireAdmin();
    return await repos.products.listAllProductStockSummaries();
  });

  // --- Purchases Handlers (Accessible to Admin & Authorized Employee) ---
  ipcMain.handle('purchases:create', async (_e, input: CreatePurchaseInput) => {
    const user = requireUser();
    const res = await repos.purchases.createPurchase(input, user.id, deviceCode, true);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('purchases:update', async (_e, { id, input }) => {
    const user = requireUser();
    const res = await repos.purchases.updatePurchase(id, input, user, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('purchases:list', async (_e, options) => {
    requireUser();
    return await repos.purchases.listPurchases(options);
  });

  ipcMain.handle('purchases:getById', async (_e, id: string) => {
    requireUser();
    return await repos.purchases.getPurchaseById(id);
  });

  ipcMain.handle('purchases:cancel', async (_e, id: string) => {
    const user = requireAdmin();
    const res = await repos.purchases.cancelPurchase(id, user.id, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  // --- Audit Logs Handlers (Tamper-proof, append-only ledger) ---
  ipcMain.handle('audits:list', async (_e, options) => {
    requireUser();
    return await repos.audit.listAuditLogs(options);
  });

  // --- Vendor Payments Handlers (Admin Only) ---
  ipcMain.handle('payments:record', async (_e, input: VendorPaymentInput) => {
    const user = requireAdmin();
    const res = await repos.payments.recordPayment(input, user.id, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('payments:list', async (_e, options) => {
    requireAdmin();
    return await repos.payments.listPayments(options);
  });

  ipcMain.handle('payments:getById', async (_e, id: string) => {
    requireAdmin();
    return await repos.payments.getPaymentById(id);
  });

  // --- Sales Handlers (Admin Only) ---
  ipcMain.handle('sales:create', async (_e, input: CreateSaleInput) => {
    const user = requireAdmin();
    const res = await repos.sales.createSale(input, user.id, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('sales:list', async (_e, options) => {
    requireAdmin();
    return await repos.sales.listSales(options);
  });

  ipcMain.handle('sales:getById', async (_e, id: string) => {
    requireAdmin();
    return await repos.sales.getSaleById(id);
  });

  ipcMain.handle('sales:cancel', async (_e, id: string) => {
    const user = requireAdmin();
    const res = await repos.sales.cancelSale(id, user.id, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  // --- Customer Receipts Handlers (Admin Only) ---
  ipcMain.handle('receipts:record', async (_e, input: CustomerReceiptInput) => {
    const user = requireAdmin();
    const res = await repos.receipts.recordReceipt(input, user.id, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('receipts:list', async (_e, options) => {
    requireAdmin();
    return await repos.receipts.listReceipts(options);
  });

  ipcMain.handle('receipts:getById', async (_e, id: string) => {
    requireAdmin();
    return await repos.receipts.getReceiptById(id);
  });

  ipcMain.handle('receipts:update', async (_e, { id, input }) => {
    const user = requireAdmin();
    const res = await repos.receipts.updateReceipt(id, input, user.id, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('receipts:delete', async (_e, { id }) => {
    const user = requireAdmin();
    const res = await repos.receipts.deleteReceipt(id, user.id, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  // --- Shop Expenses Handlers (Admin Only) ---
  ipcMain.handle('expenses:create', async (_e, input: ShopExpenseInput) => {
    const user = requireAdmin();
    const res = await repos.expenses.createExpense(input, user.id, deviceCode);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('expenses:list', async (_e, options) => {
    requireAdmin();
    return await repos.expenses.listExpenses(options);
  });

  ipcMain.handle('expenses:reverse', async (_e, { id, reason }) => {
    const user = requireAdmin();
    const res = await repos.expenses.reverseExpense(id, user.id, reason);
    syncWorker.scheduleSyncSoon();
    return res;
  });

  ipcMain.handle('expenses:listCategories', async () => {
    requireUser();
    return await repos.expenses.listCategories();
  });

  ipcMain.handle('expenses:addCategory', async (_e, name: string) => {
    requireAdmin();
    return await repos.expenses.addCustomCategory(name);
  });

  // --- Stock Handlers ---
  ipcMain.handle('stock:recordAdjustment', async (_e, input: StockAdjustmentInput) => {
    const user = requireAdmin();
    return await repos.stock.recordStockAdjustment(input, user.id, deviceCode);
  });

  ipcMain.handle('stock:listMovements', async (_e, options) => {
    requireAdmin();
    return await repos.stock.listStockMovements(options);
  });

  // --- Reports Handlers (Admin Only) ---
  ipcMain.handle('reports:getCashbook', async (_e, options) => {
    requireAdmin();
    return await repos.reports.getCashbookEntries(options);
  });

  ipcMain.handle('reports:getFinancialSummary', async (_e, { startDate, endDate }) => {
    requireAdmin();
    return await repos.reports.getFinancialSummary(startDate, endDate);
  });

  ipcMain.handle('reports:getMonthlyReport', async (_e, year: number) => {
    requireAdmin();
    return await repos.reports.getMonthlyBusinessReport(year);
  });

  ipcMain.handle('reports:getTransactionReport', async (_e, { startDate, endDate }) => {
    requireAdmin();
    return await repos.reports.getTransactionReport(startDate, endDate);
  });

  // --- Sync & Conflicts Handlers ---
  ipcMain.handle('sync:getStatus', async () => {
    return syncWorker.getState();
  });

  ipcMain.handle('sync:trigger', async () => {
    requireUser();
    await syncWorker.runSyncCycle();
    return syncWorker.getState();
  });

  ipcMain.handle('sync:listConflicts', async () => {
    requireAdmin();
    return await repos.sync.listOpenConflicts();
  });

  ipcMain.handle('sync:resolveConflict', async (_e, { conflictId, status, payload }) => {
    const user = requireAdmin();
    await repos.sync.resolveConflict(conflictId, status as ConflictStatus, user.id, payload);
    return true;
  });

  // --- Employees Management Handlers (Admin Only) ---
  ipcMain.handle('employees:list', async () => {
    requireAdmin();
    return await repos.users.listUsers();
  });

  ipcMain.handle('employees:create', async (_e, { username, fullName, password, role }) => {
    requireAdmin();
    const created = await repos.users.createUser(username, fullName, password, role);
    const state = syncWorker.getState();
    if (state.apiUrl && state.token) {
      fetch(`${state.apiUrl}/api/v1/auth/users/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.token}` },
        body: JSON.stringify({ username, fullName, password, role, active: true }),
      }).catch(() => {});
    }
    return created;
  });

  ipcMain.handle('employees:update', async (_e, { id, username, fullName, password, role, active }) => {
    requireAdmin();
    const updated = await repos.users.updateUser(id, { username, fullName, password, role, active });
    if (currentUser && currentUser.id === id) {
      currentUser = updated;
    }
    const state = syncWorker.getState();
    if (state.apiUrl && state.token) {
      fetch(`${state.apiUrl}/api/v1/auth/users/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.token}` },
        body: JSON.stringify({
          username: updated.username,
          fullName: updated.fullName,
          password: password || undefined,
          role: updated.role,
          active: updated.active,
        }),
      }).catch(() => {});
    }
    return updated;
  });

  ipcMain.handle('employees:delete', async (_e, { id }) => {
    requireAdmin();
    return await repos.users.deleteUser(id);
  });

  // --- Backup Handlers (Admin Only) ---
  ipcMain.handle('backups:create', async () => {
    requireAdmin();
    return await backupManager.createBackup();
  });

  ipcMain.handle('backups:list', async () => {
    requireAdmin();
    return backupManager.listBackups();
  });

  ipcMain.handle('backups:canRestoreSafely', async () => {
    requireAdmin();
    return await backupManager.canRestoreSafely();
  });

  ipcMain.handle('backups:restore', async (_e, filepath: string) => {
    requireAdmin();
    return await backupManager.restoreBackup(filepath);
  });

  // --- System & Device Management Handlers ---
  ipcMain.handle('system:getDeviceInfo', async () => {
    return {
      deviceCode,
      deviceName,
      apiUrl: syncWorker.getState().apiUrl,
    };
  });

  ipcMain.handle('system:setApiUrl', async (_e, url: string) => {
    // Allow configuring server URL before login (initial setup) or as Admin
    if (currentUser && currentUser.role !== UserRole.ADMIN) {
      throw new Error('Access denied: Administrator role required');
    }
    const trimmed = String(url || '').trim().replace(/\/+$/, '');
    if (trimmed && !/^https?:\/\/.+/i.test(trimmed)) {
      throw new Error('Server URL must start with https:// or http://');
    }
    deviceConfig.setApiUrl(trimmed);
    syncWorker.setApiUrl(trimmed);
    return true;
  });

  ipcMain.handle('devices:list', async () => {
    requireAdmin();
    const state = syncWorker.getState();
    if (!state.apiUrl || !state.token) {
      throw new Error('Connect and sign in to the central server to manage devices');
    }
    const res = await fetch(`${state.apiUrl}/api/v1/devices/list`, {
      headers: { Authorization: `Bearer ${state.token}` },
    });
    if (!res.ok) {
      const err: any = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch registered devices');
    }
    return await res.json();
  });

  ipcMain.handle('devices:revoke', async (_e, id: string) => {
    requireAdmin();
    const state = syncWorker.getState();
    if (!state.apiUrl || !state.token) throw new Error('Not connected to central server');
    const res = await fetch(`${state.apiUrl}/api/v1/devices/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.token}` },
    });
    if (!res.ok) throw new Error('Failed to revoke device');
    return true;
  });

  ipcMain.handle('devices:restore', async (_e, id: string) => {
    requireAdmin();
    const state = syncWorker.getState();
    if (!state.apiUrl || !state.token) throw new Error('Not connected to central server');
    const res = await fetch(`${state.apiUrl}/api/v1/devices/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.token}` },
    });
    if (!res.ok) throw new Error('Failed to restore device');
    return true;
  });
}
