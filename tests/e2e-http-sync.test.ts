/**
 * e2e-http-sync.test.ts
 *
 * End-to-end multi-device synchronization test over real HTTP (Fastify API):
 *   - Spins up Fastify `buildApp()` backed by pg-mem PostgreSQL
 *   - Creates two independent SQLite databases + DesktopSyncWorker instances (Laptop A & Laptop B)
 *   - Tests:
 *     1. First-run admin setup on Laptop A via /api/v1/auth/setup
 *     2. Laptop A creates records -> pushes over HTTP -> Laptop B logs in via /api/v1/auth/login -> pulls over HTTP
 *     3. Laptop B updates record -> pushes -> Laptop A pulls update
 *     4. Offline queueing on Laptop A -> reconnect -> syncs without duplicates
 *     5. Device revocation blocks revoked device from syncing (403 REVOKED)
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { newDb } from 'pg-mem';
import { Pool } from 'pg';
import {
  createLocalDatabase,
  PartiesRepository,
  ProductsRepository,
  SyncRepository,
} from '@inventory/database-local';
import { PG_INIT_DDL, ServerDbInstance } from '@inventory/database-server';
import { drizzle } from 'drizzle-orm/node-postgres';
import { buildApp } from '../apps/api/src/index.js';
import { DesktopSyncWorker } from '../apps/desktop/electron/sync-worker.js';

async function createInMemoryServerDb(): Promise<ServerDbInstance> {
  const mem = newDb();
  mem.public.registerFunction({
    name: 'uuid_generate_v4',
    returns: 'uuid',
    implementation: () => globalThis.crypto.randomUUID(),
  });

  const sanitizedDDL = PG_INIT_DDL
    .split('\n')
    .filter((line) => !line.trim().toUpperCase().startsWith('CREATE EXTENSION'))
    .join('\n');

  await mem.public.none(sanitizedDDL);

  const { Pool: MemPool } = mem.adapters.createPg();
  const pool = new MemPool() as unknown as Pool;
  const db = drizzle(pool) as any;

  return {
    db,
    pool,
    close: async () => {
      await pool.end();
    },
  };
}

describe('E2E HTTP Multi-Device Sync (Laptop A <-> Central Fastify API <-> Laptop B)', () => {
  let serverDb: ServerDbInstance;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let apiUrl: string;
  let closeA: () => void;
  let closeB: () => void;

  beforeEach(async () => {
    serverDb = await createInMemoryServerDb();
    app = await buildApp(serverDb);
    await app.ready();
    apiUrl = 'http://sync-api.internal';

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: any, init?: any) => {
      const urlStr = typeof input === 'string' ? input : input.url;
      if (urlStr.startsWith(apiUrl)) {
        const path = urlStr.slice(apiUrl.length) || '/';
        const headers: Record<string, string> = {};
        if (init?.headers) {
          for (const [k, v] of Object.entries(init.headers)) {
            headers[k] = String(v);
          }
        }
        const res = await app.inject({
          method: (init?.method || 'GET') as any,
          url: path,
          headers,
          payload: init?.body,
        });
        return new Response(res.body, {
          status: res.statusCode,
          headers: res.headers as any,
        });
      }
      if (urlStr.startsWith('http://offline.invalid')) {
        throw new Error('Network unreachable (simulated offline)');
      }
      return origFetch(input, init);
    }) as any;
  });

  afterEach(async () => {
    closeA?.();
    closeB?.();
    await app?.close();
    await serverDb?.close();
  });

  it('syncs records bidirectionally between Laptop A and Laptop B, handles offline queue, and enforces device revocation', async () => {
    const dbA = await createLocalDatabase('file::memory:');
    const dbB = await createLocalDatabase('file::memory:');
    closeA = dbA.close;
    closeB = dbB.close;

    const partiesA = new PartiesRepository(dbA.client);
    const partiesB = new PartiesRepository(dbB.client);
    const productsA = new ProductsRepository(dbA.client);
    const productsB = new ProductsRepository(dbB.client);
    const syncA = new SyncRepository(dbA.client);
    const syncB = new SyncRepository(dbB.client);

    // 1. Setup Admin on Laptop A
    const setupRes = await fetch(`${apiUrl}/api/v1/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessName: 'Test Trade Co',
        adminUsername: 'admin',
        adminFullName: 'Owner Admin',
        adminPassword: 'StrongPassword123!',
        initialDeviceCode: 'PC-LAPA01',
        initialDeviceName: 'Laptop A',
      }),
    });
    expect(setupRes.status).toBe(201);
    const setupData: any = await setupRes.json();

    const workerA = new DesktopSyncWorker(syncA, apiUrl, 'PC-LAPA01', setupData.token);

    // 2. Laptop A creates a party & product and syncs
    const vendorA = await partiesA.createParty(
      {
        code: 'VEN-101',
        name: 'Lahore Grain Mills',
        isVendor: true,
        isCustomer: false,
        openingPayableCents: 0,
        openingReceivableCents: 0,
        active: true,
      },
      'PC-LAPA01'
    );
    await productsA.createProduct(
      {
        code: 'WHT-01',
        sku: 'WHT-01',
        name: 'Super Wheat',
        unit: 'KG',
        openingQuantityGrams: 0,
        openingValueCents: 0,
        active: true,
      },
      'PC-LAPA01'
    );

    await workerA.runSyncCycle();
    expect(workerA.getState().status).toBe('ONLINE_SYNCED');
    expect(workerA.getState().pendingCount).toBe(0);

    // 3. Laptop B logs in with the same account and pulls Laptop A's records
    const loginResB = await fetch(`${apiUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        password: 'StrongPassword123!',
        deviceCode: 'PC-LAPB02',
        deviceName: 'Laptop B',
      }),
    });
    expect(loginResB.status).toBe(200);
    const loginDataB: any = await loginResB.json();

    const workerB = new DesktopSyncWorker(syncB, apiUrl, 'PC-LAPB02', loginDataB.token);
    await workerB.runSyncCycle();
    expect(workerB.getState().status).toBe('ONLINE_SYNCED');

    const bParties = await partiesB.listParties();
    const bProducts = await productsB.listProducts();
    expect(bParties.some((p) => p.id === vendorA.id && p.name === 'Lahore Grain Mills')).toBe(true);
    expect(bProducts.some((p) => p.sku === 'WHT-01')).toBe(true);

    // 4. Laptop B edits the party while Laptop A is offline, then both sync
    await partiesB.updateParty(vendorA.id, { name: 'Lahore Grain Mills (Updated)' }, 'PC-LAPB02');
    await workerB.runSyncCycle();

    // Laptop A creates another party while offline (unreachable URL), then reconnects
    workerA.setApiUrl('http://offline.invalid');
    const offlineParty = await partiesA.createParty(
      {
        code: 'CUS-202',
        name: 'Offline Created Buyer',
        isVendor: false,
        isCustomer: true,
        openingPayableCents: 0,
        openingReceivableCents: 0,
        active: true,
      },
      'PC-LAPA01'
    );
    await workerA.runSyncCycle();
    expect(workerA.getState().status).toBe('OFFLINE');
    expect(workerA.getState().pendingCount).toBe(1);

    // Restore connectivity on Laptop A
    workerA.setApiUrl(apiUrl);
    await workerA.runSyncCycle();
    expect(workerA.getState().status).toBe('ONLINE_SYNCED');
    expect(workerA.getState().pendingCount).toBe(0);

    // Laptop A now sees Laptop B's update, and Laptop B sees Laptop A's offline-created buyer
    const aUpdated = await partiesA.getPartyById(vendorA.id);
    expect(aUpdated?.name).toBe('Lahore Grain Mills (Updated)');

    await workerB.runSyncCycle();
    const bOfflineBuyer = await partiesB.getPartyById(offlineParty.id);
    expect(bOfflineBuyer?.name).toBe('Offline Created Buyer');

    // 5. Revoke Laptop B and verify sync is blocked with REVOKED
    const devListRes = await fetch(`${apiUrl}/api/v1/devices/list`, {
      headers: { Authorization: `Bearer ${setupData.token}` },
    });
    const devList: any[] = await devListRes.json();
    const laptopBRec = devList.find((d) => d.deviceCode === 'PC-LAPB02');
    expect(laptopBRec).toBeDefined();

    const revokeRes = await fetch(`${apiUrl}/api/v1/devices/${laptopBRec.id}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${setupData.token}` },
    });
    expect(revokeRes.status).toBe(200);

    await workerB.runSyncCycle();
    expect(workerB.getState().status).toBe('REVOKED');
  });
});
