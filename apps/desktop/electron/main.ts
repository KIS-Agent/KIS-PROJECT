import { app, BrowserWindow } from 'electron';
import path from 'path';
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
} from '@inventory/database-local';
import { DesktopSyncWorker } from './sync-worker.js';
import { BackupManager } from './backup-manager.js';
import { registerIpcHandlers, AppRepositories } from './ipc-handlers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow: BrowserWindow | null = null;
let syncWorker: DesktopSyncWorker | null = null;

async function createWindow() {
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
  const userDataDir = app.getPath('userData');
  const dbFilePath = path.join(userDataDir, 'inventory.db');
  const dbUrl = `file:${dbFilePath}`;

  console.log(`Connecting local SQLite database at: ${dbFilePath}`);
  const { client } = await createLocalDatabase(dbUrl);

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
  };

  const deviceCode = process.env.DEVICE_CODE || 'PC01';
  const apiUrl = process.env.VITE_API_URL || 'http://localhost:4000';

  syncWorker = new DesktopSyncWorker(repos.sync, apiUrl, deviceCode);
  const backupManager = new BackupManager(dbUrl, client, userDataDir);

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 868,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0f172a',
    title: 'Enterprise Inventory & Financial Management',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  registerIpcHandlers(repos, syncWorker, backupManager, deviceCode, mainWindow);

  syncWorker.start(10000);

  if (isDev && process.env['VITE_DEV_SERVER_URL']) {
    await mainWindow.loadURL(process.env['VITE_DEV_SERVER_URL']);
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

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
