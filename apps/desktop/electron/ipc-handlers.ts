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
  deviceCode: string,
  mainWindow: BrowserWindow
): void {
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
    // 1. Try local offline authentication
    let user = await repos.users.authenticateOffline(username, password);

    // 2. If not found locally, try online login to fetch user and update local credentials
    if (!user) {
      const state = syncWorker.getState();
      try {
        const res = await fetch(`${state.apiUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        if (res.ok) {
          const data: any = await res.json();
          // Save user locally for offline access
          user = await repos.users.createUser(
            data.user.username,
            data.user.fullName,
            password,
            data.user.role
          );
          syncWorker.setToken(data.token);
        }
      } catch (err) {
        console.error('Online login attempt failed:', err);
      }
    }

    if (!user) {
      throw new Error('Invalid username or password');
    }

    currentUser = user;

    // 3. Ensure sync worker has an authorized token from the central sync server
    const state = syncWorker.getState();
    try {
      const tokenRes = await fetch(`${state.apiUrl}/api/v1/auth/sync-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceCode,
          username: user.username,
          role: user.role,
        }),
      });
      if (tokenRes.ok) {
        const data: any = await tokenRes.json();
        if (data.token) {
          syncWorker.setToken(data.token);
        }
      }
    } catch (err) {
      console.log('[auth:login] Sync token acquisition deferred:', err);
    }

    // Trigger immediate sync cycle in the background
    syncWorker.runSyncCycle().catch(() => {});

    return user;
  });

  ipcMain.handle('auth:logout', async () => {
    currentUser = null;
    syncWorker.setToken(undefined);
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
    try {
      const res = await fetch(`${state.apiUrl}/api/v1/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const data: any = await res.json();
        syncWorker.setToken(data.token);
        if (data.device?.deviceCode) {
          syncWorker.setDeviceId(data.device.deviceCode);
        }
      }
    } catch (onlineErr) {
      console.warn('Central server setup skipped or offline:', onlineErr);
    }

    currentUser = admin;
    return admin;
  });

  // --- Parties Handlers (Vendors & Customers) ---
  ipcMain.handle('parties:create', async (_e, input: PartyInput) => {
    requireUser();
    return await repos.parties.createParty(input, deviceCode);
  });

  ipcMain.handle('parties:update', async (_e, { id, input }) => {
    requireUser();
    return await repos.parties.updateParty(id, input, deviceCode);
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
    return await repos.products.createProduct(input, deviceCode);
  });

  ipcMain.handle('products:update', async (_e, { id, input }) => {
    requireAdmin();
    return await repos.products.updateProduct(id, input, deviceCode);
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
    const canMakePayment = user.role === UserRole.ADMIN;
    return await repos.purchases.createPurchase(input, user.id, deviceCode, canMakePayment);
  });

  ipcMain.handle('purchases:update', async (_e, { id, input }) => {
    const user = requireUser();
    return await repos.purchases.updatePurchase(id, input, user, deviceCode);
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
    return await repos.purchases.cancelPurchase(id, user.id, deviceCode);
  });

  // --- Audit Logs Handlers (Tamper-proof, append-only ledger) ---
  ipcMain.handle('audits:list', async (_e, options) => {
    requireUser();
    return await repos.audit.listAuditLogs(options);
  });

  // --- Vendor Payments Handlers (Admin Only) ---
  ipcMain.handle('payments:record', async (_e, input: VendorPaymentInput) => {
    const user = requireAdmin();
    return await repos.payments.recordPayment(input, user.id, deviceCode);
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
    return await repos.sales.createSale(input, user.id, deviceCode);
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
    return await repos.sales.cancelSale(id, user.id, deviceCode);
  });

  // --- Customer Receipts Handlers (Admin Only) ---
  ipcMain.handle('receipts:record', async (_e, input: CustomerReceiptInput) => {
    const user = requireAdmin();
    return await repos.receipts.recordReceipt(input, user.id, deviceCode);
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
    return await repos.receipts.updateReceipt(id, input, user.id, deviceCode);
  });

  ipcMain.handle('receipts:delete', async (_e, { id }) => {
    const user = requireAdmin();
    return await repos.receipts.deleteReceipt(id, user.id, deviceCode);
  });

  // --- Shop Expenses Handlers (Admin Only) ---
  ipcMain.handle('expenses:create', async (_e, input: ShopExpenseInput) => {
    const user = requireAdmin();
    return await repos.expenses.createExpense(input, user.id, deviceCode);
  });

  ipcMain.handle('expenses:list', async (_e, options) => {
    requireAdmin();
    return await repos.expenses.listExpenses(options);
  });

  ipcMain.handle('expenses:reverse', async (_e, { id, reason }) => {
    const user = requireAdmin();
    return await repos.expenses.reverseExpense(id, user.id, reason);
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
    return await repos.users.createUser(username, fullName, password, role);
  });

  ipcMain.handle('employees:update', async (_e, { id, username, fullName, password, role, active }) => {
    requireAdmin();
    const updated = await repos.users.updateUser(id, { username, fullName, password, role, active });
    if (currentUser && currentUser.id === id) {
      currentUser = updated;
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

  // --- System Handlers ---
  ipcMain.handle('system:getDeviceInfo', async () => {
    return {
      deviceCode,
      apiUrl: syncWorker.getState().apiUrl,
    };
  });

  ipcMain.handle('system:setApiUrl', async (_e, url: string) => {
    requireAdmin();
    syncWorker.setApiUrl(url);
    return true;
  });
}
