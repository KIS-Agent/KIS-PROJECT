import { app, BrowserWindow, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  createLocalDatabase,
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
import { DesktopSyncWorker } from './sync-worker.js';
import { BackupManager } from './backup-manager.js';
import { registerIpcHandlers, AppRepositories } from './ipc-handlers.js';

// Resolve __dirname safely across both CommonJS and ESM bundling
const currentDir = typeof __dirname !== 'undefined'
  ? __dirname
  : path.dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;
let syncWorker: DesktopSyncWorker | null = null;

async function createWindow() {
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  const preloadPath = fs.existsSync(path.join(currentDir, 'preload.js'))
    ? path.join(currentDir, 'preload.js')
    : path.join(currentDir, 'preload.cjs');
  console.log(`[main] Loading preload script from: ${preloadPath}`);

  const iconPath = path.join(currentDir, '../public/logo.jpg');

  // ── 1. Create BrowserWindow FIRST so preload always loads ──────────────
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 868,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#052e16',
    title: 'خالد ارشاد کمیشن ایجنٹس (Khalid Irshad Commission Agents)',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // ── 2. Load the renderer (preload attaches window.electronAPI) ─────────
  if (isDev && process.env['VITE_DEV_SERVER_URL']) {
    await mainWindow.loadURL(process.env['VITE_DEV_SERVER_URL']);
  } else {
    await mainWindow.loadFile(path.join(currentDir, '../dist/index.html'));
  }

  mainWindow.show();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // ── 3. Initialize database and services in the background ──────────────
  try {
    const userDataDir = app.getPath('userData');
    const dbFilePath = path.join(userDataDir, 'inventory.db');
    const dbUrl = `file:${dbFilePath}`;

    console.log(`[main] Connecting local SQLite database at: ${dbFilePath}`);
    const { client } = await createLocalDatabase(dbUrl);
    console.log('[main] SQLite database initialized successfully.');

    // Initialize repositories
    const productsRepo = new ProductsRepository(client);
    const repos: AppRepositories = {
      parties: new PartiesRepository(client),
      products: productsRepo,
      purchases: new PurchasesRepository(client),
      payments: new PaymentsRepository(client),
      sales: new SalesRepository(client, productsRepo),
      receipts: new ReceiptsRepository(client),
      expenses: new ExpensesRepository(client),
      stock: new StockRepository(client),
      reports: new ReportsRepository(client, productsRepo),
      sync: new SyncRepository(client),
      users: new UsersRepository(client),
      audit: new AuditRepository(client),
    };

    const deviceCode = process.env.DEVICE_CODE || 'PC01';
    const apiUrl = process.env.VITE_API_URL || 'http://localhost:4000';

    syncWorker = new DesktopSyncWorker(repos.sync, apiUrl, deviceCode);
    const backupManager = new BackupManager(dbUrl, client, userDataDir);

    registerIpcHandlers(repos, syncWorker, backupManager, deviceCode, mainWindow!);
    console.log('[main] IPC handlers registered. Application ready.');

    syncWorker.start(10000);

    // Notify renderer that backend is ready
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('backend:ready');
    }
  } catch (err: any) {
    console.error('[main] FATAL: Failed to initialize application backend:', err);

    // Show error dialog to the user
    dialog.showErrorBox(
      'Initialization Error',
      `The application failed to initialize its local database.\n\n` +
      `Error: ${err.message || String(err)}\n\n` +
      `Please check the console output (DevTools → Console) for details.\n` +
      `You may need to reinstall the application or delete the local database.`
    );
  }
}

app.whenReady().then(createWindow).catch((err) => {
  console.error('[main] FATAL: Application failed to start:', err);
  dialog.showErrorBox('Startup Error', `Application failed to start:\n${err.message || err}`);
  app.quit();
});

app.on('window-all-closed', () => {
  if (syncWorker) {
    syncWorker.stop();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
