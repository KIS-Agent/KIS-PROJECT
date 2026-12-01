import { app, BrowserWindow, dialog, session } from 'electron';
import { fork, ChildProcess } from 'child_process';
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
import { DeviceConfigStore } from './device-config.js';
import { registerIpcHandlers, AppRepositories } from './ipc-handlers.js';

// Resolve __dirname safely across both CommonJS and ESM bundling
const currentDir = typeof __dirname !== 'undefined'
  ? __dirname
  : path.dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;
let syncWorker: DesktopSyncWorker | null = null;
let apiProcess: ChildProcess | null = null;

async function ensureApiServerRunning(apiUrl: string): Promise<void> {
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 1000);
    const res = await fetch(`${apiUrl}/health`, { signal: controller.signal });
    clearTimeout(t);
    if (res.ok) {
      console.log(`[main] Central API server is already online at ${apiUrl}`);
      return;
    }
  } catch {
    // API not responding, launch background API service
  }

  const candidatePaths = [
    path.resolve(currentDir, '../../api/dist/index.js'),
    path.resolve(currentDir, '../../../apps/api/dist/index.js'),
    path.resolve(process.cwd(), 'apps/api/dist/index.js'),
  ];

  const apiPath = candidatePaths.find((p) => fs.existsSync(p));
  if (apiPath) {
    console.log(`[main] Launching background Central Sync API from: ${apiPath}`);
    try {
      apiProcess = fork(apiPath, [], {
        env: { ...process.env, PORT: '5000', HOST: '0.0.0.0' },
        stdio: 'inherit',
      });
      apiProcess.on('error', (err) => {
        console.error('[main] Background API process error:', err);
      });
      apiProcess.on('exit', (code, signal) => {
        console.log(`[main] Background API process terminated (${code}, ${signal})`);
        apiProcess = null;
      });
    } catch (spawnErr) {
      console.error('[main] Could not launch background API process:', spawnErr);
    }
  }
}

async function createWindow() {
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  const preloadPath = fs.existsSync(path.join(currentDir, 'preload.js'))
    ? path.join(currentDir, 'preload.js')
    : path.join(currentDir, 'preload.cjs');
  console.log(`[main] Loading preload script from: ${preloadPath}`);

  const iconPath = fs.existsSync(path.join(currentDir, '../build/icon.ico'))
    ? path.join(currentDir, '../build/icon.ico')
    : path.join(currentDir, '../public/logo.jpg');

  // Enforce Content Security Policy in production
  if (!isDev) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'self'; frame-ancestors 'none';",
          ],
        },
      });
    });
  }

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
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      zoomFactor: 1.0,
    },
  });

  // Prevent unauthorized navigation or popup windows
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedDev = isDev && process.env['VITE_DEV_SERVER_URL'] && targetUrl.startsWith(process.env['VITE_DEV_SERVER_URL']);
    if (!allowedDev && !targetUrl.startsWith('file://')) {
      event.preventDefault();
    }
  });

  // ── 2. Load the renderer (preload attaches window.electronAPI) ─────────
  if (isDev && process.env['VITE_DEV_SERVER_URL']) {
    await mainWindow.loadURL(process.env['VITE_DEV_SERVER_URL']);
  } else {
    await mainWindow.loadFile(path.join(currentDir, '../dist/index.html'));
  }

  mainWindow.show();
  mainWindow.maximize();
  mainWindow.webContents.setZoomFactor(1.0);
  mainWindow.webContents.setVisualZoomLevelLimits(1, 3);

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow?.webContents.setVisualZoomLevelLimits(1, 3);
  });

  // Enable reliable Ctrl + "+" / "=" (without requiring Shift), Ctrl + "-", Ctrl + "0" zoom
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || (!input.control && !input.meta)) return;

    const isZoomIn =
      input.key === '+' ||
      input.key === '=' ||
      input.code === 'Equal' ||
      input.code === 'NumpadAdd';
    const isZoomOut =
      input.key === '-' ||
      input.key === '_' ||
      input.code === 'Minus' ||
      input.code === 'NumpadSubtract';
    const isZoomReset =
      input.key === '0' ||
      input.code === 'Digit0' ||
      input.code === 'Numpad0';

    if (isZoomIn) {
      event.preventDefault();
      const next = Math.min(5, mainWindow!.webContents.getZoomLevel() + 0.5);
      mainWindow!.webContents.setZoomLevel(next);
    } else if (isZoomOut) {
      event.preventDefault();
      const next = Math.max(-5, mainWindow!.webContents.getZoomLevel() - 0.5);
      mainWindow!.webContents.setZoomLevel(next);
    } else if (isZoomReset) {
      event.preventDefault();
      mainWindow!.webContents.setZoomLevel(0);
    }
  });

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

    const defaultApiUrl = isDev
      ? (process.env.VITE_API_URL || 'http://localhost:5000')
      : (process.env.VITE_PRODUCTION_API_URL || '');

    const deviceConfig = new DeviceConfigStore(
      userDataDir,
      defaultApiUrl,
      process.env.DEVICE_CODE
    );
    const deviceCode = deviceConfig.getDeviceCode();
    const apiUrl = deviceConfig.getApiUrl();

    // Only auto-start local API server during local development
    if (isDev && apiUrl.startsWith('http://localhost')) {
      await ensureApiServerRunning(apiUrl);
    }

    syncWorker = new DesktopSyncWorker(
      repos.sync,
      apiUrl,
      deviceCode,
      deviceConfig.getToken()
    );
    const backupManager = new BackupManager(dbUrl, client, userDataDir);

    registerIpcHandlers(repos, syncWorker, backupManager, deviceConfig, mainWindow!);
    console.log(`[main] IPC handlers registered for device ${deviceCode}. Application ready.`);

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
  if (apiProcess) {
    apiProcess.kill();
    apiProcess = null;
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
