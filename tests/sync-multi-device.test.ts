/**
 * sync-multi-device.test.ts
 *
 * Integration tests for the synchronization engine using:
 *   - Two independent in-memory SQLite databases (simulates Device 1 and Device 2)
 *   - One in-memory PostgreSQL database via pg-mem (simulates the central server)
 *   - CentralSyncEngine for push/pull logic
 *
 * Tests:
 *   1. Offline creation on Device 1 → push → visible on server
 *   2. Device 2 pulls changes from server after Device 1 pushed
 *   3. Idempotency: duplicate operation submission returns DUPLICATE
 *   4. Incremental pull cursor advances correctly
 *   5. Employee sync filtering: ADMIN-only records not returned to EMPLOYEE pulls
 *   6. EMPLOYEE push rejection: employees cannot push forbidden operation types
 *   7. Mixed batch: some accepted, some rejected independently
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { newDb } from 'pg-mem';
import { Pool } from 'pg';
import {
  createLocalDatabase,
  PartiesRepository,
  ProductsRepository,
  PurchasesRepository,
  SyncRepository,
  UsersRepository,
} from '@inventory/database-local';
import {
  CentralSyncEngine,
  PG_INIT_DDL,
} from '@inventory/database-server';
import { UserRole, OperationType } from '@inventory/shared';

// ---------------------------------------------------------------------------
// Setup helpers
// ---------------------------------------------------------------------------

/**
 * Creates a pg-mem-backed Pool that the CentralSyncEngine accepts.
 *
 * pg-mem does not support CREATE EXTENSION, so we strip that DDL line and
 * register uuid_generate_v4 as a passthrough (not used in our code — we
 * generate UUIDs in application logic via crypto.randomUUID).
 */
async function createInMemoryPgPool(): Promise<Pool> {
  const mem = newDb();

  mem.public.registerFunction({
    name: 'uuid_generate_v4',
    returns: 'uuid',
    implementation: () => globalThis.crypto.randomUUID(),
  });

  // Strip CREATE EXTENSION lines — pg-mem has built-in UUID support
  const sanitizedDDL = PG_INIT_DDL
    .split('\n')
    .filter((line) => !line.trim().toUpperCase().startsWith('CREATE EXTENSION'))
    .join('\n');

  await mem.public.none(sanitizedDDL);

  const { Pool: MemPool } = mem.adapters.createPg();
  return new MemPool() as unknown as Pool;
}

interface DeviceContext {
  close: () => void;
  parties: PartiesRepository;
  products: ProductsRepository;
  purchases: PurchasesRepository;
  sync: SyncRepository;
  users: UsersRepository;
  deviceCode: string;
  deviceId: string;
}

let deviceDbCounter = 0;

async function createDevice(deviceCode: string, deviceId: string): Promise<DeviceContext> {
  // Each device gets its own isolated in-memory SQLite database.
  // file::memory: creates a fresh DB on every createClient call.
  const { client, close } = await createLocalDatabase('file::memory:');
  return {
    close,
    parties: new PartiesRepository(client),
    products: new ProductsRepository(client),
    purchases: new PurchasesRepository(client),
    sync: new SyncRepository(client),
    users: new UsersRepository(client),
    deviceCode,
    deviceId,
  };
}

interface TestEnv {
  device1: DeviceContext;
  device2: DeviceContext;
  engine: CentralSyncEngine;
  pgPool: Pool;
}

async function createTestEnv(): Promise<TestEnv> {
  const pgPool = await createInMemoryPgPool();
  const engine = new CentralSyncEngine(pgPool);
  const device1 = await createDevice('PC01', 'device-001');
  const device2 = await createDevice('PC02', 'device-002');
  return { device1, device2, engine, pgPool };
}

async function teardownTestEnv(env: TestEnv | undefined): Promise<void> {
  if (!env) return;
  env.device1.close();
  env.device2.close();
  try { await env.pgPool.end(); } catch {}
}

// ---------------------------------------------------------------------------
// 1. Offline creation on Device 1 → push to server
// ---------------------------------------------------------------------------
describe('Sync: Device 1 offline creation → push', () => {
  let env: TestEnv | undefined;
  let adminUserId: string;

  beforeEach(async () => {
    env = await createTestEnv();
    const user = await env.device1.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);
    adminUserId = user.id;
  });

  afterEach(async () => { await teardownTestEnv(env); env = undefined; });

  it('pushes a party operation and server returns ACCEPTED', async () => {
    await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Faizan Traders', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );

    const ops = await env!.device1.sync.getPendingOutboxOperations();
    const partyOp = ops.find((op) => op.operationType === OperationType.UPSERT_PARTY);
    expect(partyOp).toBeDefined();

    const results = await env!.engine.applyPushedOperations(env!.device1.deviceId, [partyOp!], UserRole.ADMIN);

    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('ACCEPTED');
    expect(results[0].revision).toBeDefined();
    expect(results[0].revision!).toBeGreaterThan(0);
  });

  it('pushes party + product + purchase and purchase returns ACCEPTED', async () => {
    const vendor = await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Test Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );
    const product = await env!.device1.products.createProduct(
      { code: 'PRD-001', name: 'Sugar', unit: 'KG', openingQuantityGrams: 0, openingValueCents: 0, active: true },
      env!.device1.deviceCode
    );
    await env!.device1.purchases.createPurchase(
      { purchaseDate: '2026-01-15', vendorId: vendor.id, items: [{ productId: product.id, quantityGrams: 5000, ratePerKgCents: 10000 }] },
      adminUserId, env!.device1.deviceCode, true
    );

    const ops = await env!.device1.sync.getPendingOutboxOperations();
    const results = await env!.engine.applyPushedOperations(env!.device1.deviceId, ops, UserRole.ADMIN);

    const purchaseResult = results.find(
      (r) => ops.find((op) => op.operationId === r.operationId)?.operationType === OperationType.CREATE_PURCHASE
    );
    expect(purchaseResult?.status).toBe('ACCEPTED');
  });
});

// ---------------------------------------------------------------------------
// 2. Device 2 pulls changes after Device 1 pushed
// ---------------------------------------------------------------------------
describe('Sync: Device 2 pulls after Device 1 push', () => {
  let env: TestEnv | undefined;

  beforeEach(async () => { env = await createTestEnv(); });
  afterEach(async () => { await teardownTestEnv(env); env = undefined; });

  it('Device 2 receives party change created by Device 1', async () => {
    await env!.device1.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);

    await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Cross-Device Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );

    const ops = await env!.device1.sync.getPendingOutboxOperations();
    const partyOp = ops.find((op) => op.operationType === OperationType.UPSERT_PARTY)!;
    await env!.engine.applyPushedOperations(env!.device1.deviceId, [partyOp], UserRole.ADMIN);

    const pullResult = await env!.engine.pullChanges(env!.device2.deviceId, 0, UserRole.ADMIN);

    expect(pullResult.changes.length).toBeGreaterThan(0);
    expect(pullResult.highestRevision).toBeGreaterThan(0);

    const partyChange = pullResult.changes.find((c) => c.entityId === partyOp.entityId);
    expect(partyChange).toBeDefined();
    expect(partyChange?.operationType).toBe(OperationType.UPSERT_PARTY);
    expect(partyChange?.originDeviceId).toBe(env!.device1.deviceId);
  });

  it('incremental pull from cursor returns only new changes', async () => {
    await env!.device1.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);

    // Push first vendor
    const vendor1 = await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Vendor One', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );
    let ops = await env!.device1.sync.getPendingOutboxOperations();
    await env!.engine.applyPushedOperations(env!.device1.deviceId, ops.filter((o) => o.entityId === vendor1.id), UserRole.ADMIN);

    // First pull
    const firstPull = await env!.engine.pullChanges(env!.device2.deviceId, 0, UserRole.ADMIN);
    const cursorAfterFirst = firstPull.highestRevision;
    expect(firstPull.changes.length).toBeGreaterThan(0);

    // Push second vendor
    const vendor2 = await env!.device1.parties.createParty(
      { code: 'VEN-002', name: 'Vendor Two', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );
    ops = await env!.device1.sync.getPendingOutboxOperations();
    await env!.engine.applyPushedOperations(env!.device1.deviceId, ops.filter((o) => o.entityId === vendor2.id), UserRole.ADMIN);

    // Incremental pull
    const secondPull = await env!.engine.pullChanges(env!.device2.deviceId, cursorAfterFirst, UserRole.ADMIN);

    expect(secondPull.changes.length).toBeGreaterThan(0);
    expect(secondPull.highestRevision).toBeGreaterThan(cursorAfterFirst);
    // First vendor NOT in second pull
    expect(secondPull.changes.find((c) => c.entityId === vendor1.id)).toBeUndefined();
    // Second vendor IS in second pull
    expect(secondPull.changes.find((c) => c.entityId === vendor2.id)).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// 3. Idempotency: duplicate operation submission
// ---------------------------------------------------------------------------
describe('Sync: Idempotency', () => {
  let env: TestEnv | undefined;

  beforeEach(async () => { env = await createTestEnv(); });
  afterEach(async () => { await teardownTestEnv(env); env = undefined; });

  it('returns DUPLICATE for a re-submitted operation (lost ack retry)', async () => {
    await env!.device1.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);
    await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Test Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );

    const ops = await env!.device1.sync.getPendingOutboxOperations();
    const partyOp = ops.find((op) => op.operationType === OperationType.UPSERT_PARTY)!;

    const first = await env!.engine.applyPushedOperations(env!.device1.deviceId, [partyOp], UserRole.ADMIN);
    expect(first[0].status).toBe('ACCEPTED');

    // Simulate client retrying because it didn't receive the ack
    const second = await env!.engine.applyPushedOperations(env!.device1.deviceId, [partyOp], UserRole.ADMIN);
    expect(second[0].status).toBe('DUPLICATE');

    const third = await env!.engine.applyPushedOperations(env!.device1.deviceId, [partyOp], UserRole.ADMIN);
    expect(third[0].status).toBe('DUPLICATE');
  });

  it('server change log has exactly one entry after repeated pushes of the same op', async () => {
    await env!.device1.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);
    await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Idempotency Test Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );

    const ops = await env!.device1.sync.getPendingOutboxOperations();
    const op = ops.find((o) => o.operationType === OperationType.UPSERT_PARTY)!;

    await env!.engine.applyPushedOperations(env!.device1.deviceId, [op], UserRole.ADMIN);
    await env!.engine.applyPushedOperations(env!.device1.deviceId, [op], UserRole.ADMIN);
    await env!.engine.applyPushedOperations(env!.device1.deviceId, [op], UserRole.ADMIN);

    const pull = await env!.engine.pullChanges('any-device', 0, UserRole.ADMIN);
    // The entity should appear exactly once — idempotent application
    expect(pull.changes.filter((c) => c.entityId === op.entityId)).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// 4. Employee sync filtering
// ---------------------------------------------------------------------------
describe('Sync: Employee filtering — ADMIN-only records invisible to EMPLOYEE', () => {
  let env: TestEnv | undefined;

  beforeEach(async () => { env = await createTestEnv(); });
  afterEach(async () => { await teardownTestEnv(env); env = undefined; });

  it('EMPLOYEE pull does NOT receive sale change log entries', async () => {
    // First push a party (customer) so the sale FK constraint passes in pg-mem
    const customerId = crypto.randomUUID();
    const partyOp = {
      id: crypto.randomUUID(), operationId: 'op-party-cust',
      deviceId: env!.device1.deviceId,
      operationType: OperationType.UPSERT_PARTY as const,
      entityType: 'party', entityId: customerId,
      payload: {
        id: customerId, code: 'CUST-001', name: 'Test Customer',
        isVendor: false, isCustomer: true,
        openingPayableCents: 0, openingReceivableCents: 0, active: true,
      },
      attempts: 0, status: 'PENDING' as const, createdAt: new Date().toISOString(),
    };
    await env!.engine.applyPushedOperations(env!.device1.deviceId, [partyOp], UserRole.ADMIN);

    // Now push a CREATE_SALE operation referencing the existing customer
    const saleId = crypto.randomUUID();
    const saleOp = {
      id: crypto.randomUUID(),
      operationId: 'op-sale-001',
      deviceId: env!.device1.deviceId,
      operationType: OperationType.CREATE_SALE as const,
      entityType: 'sale',
      entityId: saleId,
      payload: {
        id: saleId, docNumber: 'SAL-PC01-000001', saleDate: '2026-01-15',
        customerId, subtotalCents: 50000, totalExpenseCents: 0,
        totalAmountCents: 50000, receivedAmountCents: 0, remainingAmountCents: 50000,
        paymentStatus: 'UNPAID', createdByUserId: 'admin-id', isCancelled: false, items: [],
      },
      attempts: 0, status: 'PENDING' as const, createdAt: new Date().toISOString(),
    };

    const pushResults = await env!.engine.applyPushedOperations(env!.device1.deviceId, [saleOp], UserRole.ADMIN);
    expect(pushResults[0].status).toBe('ACCEPTED');

    // EMPLOYEE pull → no sale
    const employeePull = await env!.engine.pullChanges(env!.device2.deviceId, 0, UserRole.EMPLOYEE);
    expect(employeePull.changes.find((c) => c.entityId === saleId)).toBeUndefined();

    // ADMIN pull → has sale
    const adminPull = await env!.engine.pullChanges(env!.device1.deviceId, 0, UserRole.ADMIN);
    expect(adminPull.changes.find((c) => c.entityId === saleId)).toBeDefined();
  });

  it('EMPLOYEE pull DOES receive party changes (EMPLOYEE-visible)', async () => {
    await env!.device1.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);

    const vendor = await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Test Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );

    const ops = await env!.device1.sync.getPendingOutboxOperations();
    const partyOp = ops.find((op) => op.operationType === OperationType.UPSERT_PARTY)!;
    await env!.engine.applyPushedOperations(env!.device1.deviceId, [partyOp], UserRole.ADMIN);

    const employeePull = await env!.engine.pullChanges(env!.device2.deviceId, 0, UserRole.EMPLOYEE);
    expect(employeePull.changes.find((c) => c.entityId === vendor.id)).toBeDefined();
  });

  it('EMPLOYEE pull does NOT receive customer receipt entries', async () => {
    const receiptId = 'receipt-id-001';
    const receiptOp = {
      id: 'op-id-rcpt-001', operationId: 'op-rcpt-001',
      deviceId: env!.device1.deviceId,
      operationType: OperationType.RECORD_CUSTOMER_RECEIPT as const,
      entityType: 'customer_receipt', entityId: receiptId,
      payload: { id: receiptId, amountCents: 10000, customerId: 'cust-id' },
      attempts: 0, status: 'PENDING' as const, createdAt: new Date().toISOString(),
    };

    await env!.engine.applyPushedOperations(env!.device1.deviceId, [receiptOp], UserRole.ADMIN);

    const employeePull = await env!.engine.pullChanges(env!.device2.deviceId, 0, UserRole.EMPLOYEE);
    expect(employeePull.changes.find((c) => c.entityId === receiptId)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 5. EMPLOYEE push rejection for forbidden operations
// ---------------------------------------------------------------------------
describe('Sync: EMPLOYEE push rejection for forbidden operations', () => {
  let env: TestEnv | undefined;

  beforeEach(async () => { env = await createTestEnv(); });
  afterEach(async () => { await teardownTestEnv(env); env = undefined; });

  it('rejects CREATE_SALE from an EMPLOYEE device', async () => {
    const op = {
      id: 'op-id-001', operationId: 'op-001',
      deviceId: env!.device1.deviceId, operationType: OperationType.CREATE_SALE as const,
      entityType: 'sale', entityId: 'sale-id', payload: {},
      attempts: 0, status: 'PENDING' as const, createdAt: new Date().toISOString(),
    };
    const results = await env!.engine.applyPushedOperations(env!.device1.deviceId, [op], UserRole.EMPLOYEE);
    expect(results[0].status).toBe('REJECTED');
    expect(results[0].reason).toContain('EMPLOYEE');
  });

  it('rejects RECORD_CUSTOMER_RECEIPT from an EMPLOYEE device', async () => {
    const op = {
      id: 'op-id-002', operationId: 'op-002',
      deviceId: env!.device1.deviceId, operationType: OperationType.RECORD_CUSTOMER_RECEIPT as const,
      entityType: 'customer_receipt', entityId: 'rcpt-id', payload: {},
      attempts: 0, status: 'PENDING' as const, createdAt: new Date().toISOString(),
    };
    const results = await env!.engine.applyPushedOperations(env!.device1.deviceId, [op], UserRole.EMPLOYEE);
    expect(results[0].status).toBe('REJECTED');
  });

  it('rejects CREATE_SHOP_EXPENSE from an EMPLOYEE device', async () => {
    const op = {
      id: 'op-id-003', operationId: 'op-003',
      deviceId: env!.device1.deviceId, operationType: OperationType.CREATE_SHOP_EXPENSE as const,
      entityType: 'shop_expense', entityId: 'exp-id', payload: {},
      attempts: 0, status: 'PENDING' as const, createdAt: new Date().toISOString(),
    };
    const results = await env!.engine.applyPushedOperations(env!.device1.deviceId, [op], UserRole.EMPLOYEE);
    expect(results[0].status).toBe('REJECTED');
  });

  it('allows EMPLOYEE to push UPSERT_PARTY (not role-restricted)', async () => {
    await env!.device1.users.createUser('emp', 'Employee', 'pass', UserRole.EMPLOYEE);
    const vendor = await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Employee Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );

    const ops = await env!.device1.sync.getPendingOutboxOperations();
    const partyOp = ops.find((op) => op.operationType === OperationType.UPSERT_PARTY)!;

    const results = await env!.engine.applyPushedOperations(env!.device1.deviceId, [partyOp], UserRole.EMPLOYEE);
    // UPSERT_PARTY is not in the forbidden list → ACCEPTED
    expect(results[0].status).toBe('ACCEPTED');
  });
});

// ---------------------------------------------------------------------------
// 6. Mixed batch: some accepted, some rejected independently
// ---------------------------------------------------------------------------
describe('Sync: Mixed batch processing', () => {
  let env: TestEnv | undefined;

  beforeEach(async () => { env = await createTestEnv(); });
  afterEach(async () => { await teardownTestEnv(env); env = undefined; });

  it('processes valid party op and rejects forbidden sale op in the same batch', async () => {
    await env!.device1.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);

    await env!.device1.parties.createParty(
      { code: 'VEN-001', name: 'Valid Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      env!.device1.deviceCode
    );

    const ops = await env!.device1.sync.getPendingOutboxOperations();
    const partyOp = ops.find((op) => op.operationType === OperationType.UPSERT_PARTY)!;

    const forbiddenOp = {
      id: 'op-bad-id', operationId: 'op-bad-001',
      deviceId: env!.device1.deviceId, operationType: OperationType.CREATE_SALE as const,
      entityType: 'sale', entityId: 'sale-bad', payload: {},
      attempts: 0, status: 'PENDING' as const, createdAt: new Date().toISOString(),
    };

    // Push as EMPLOYEE: party OK, sale REJECTED
    const results = await env!.engine.applyPushedOperations(
      env!.device1.deviceId, [partyOp, forbiddenOp], UserRole.EMPLOYEE
    );

    expect(results).toHaveLength(2);
    expect(results.find((r) => r.operationId === partyOp.operationId)?.status).toBe('ACCEPTED');
    expect(results.find((r) => r.operationId === forbiddenOp.operationId)?.status).toBe('REJECTED');
  });
});
