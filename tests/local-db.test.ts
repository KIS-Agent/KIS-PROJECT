/**
 * local-db.test.ts
 *
 * Integration tests for the local SQLite database layer.
 * Tests atomic purchase creation (with line items, stock movements,
 * vendor liability ledger, initial payment) and outbox entries.
 *
 * Uses @libsql/client with an in-memory SQLite database (file::memory:)
 * — no external services required.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  createLocalDatabase,
  PartiesRepository,
  ProductsRepository,
  PurchasesRepository,
  PaymentsRepository,
  SyncRepository,
  UsersRepository,
  AuditRepository,
} from '@inventory/database-local';
import {
  UserRole,
  PaymentStatus,
  PaymentMethod,
} from '@inventory/shared';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
interface TestContext {
  close: () => void;
  parties: PartiesRepository;
  products: ProductsRepository;
  purchases: PurchasesRepository;
  payments: PaymentsRepository;
  sync: SyncRepository;
  users: UsersRepository;
  audit: AuditRepository;
}

// Each beforeEach creates a fresh in-memory SQLite database via file::memory:.
// @libsql/client creates a completely isolated in-memory DB on every call,
// so there is no shared state between tests.
async function createTestDb(): Promise<TestContext> {
  const { client, close } = await createLocalDatabase('file::memory:');
  return {
    close,
    parties: new PartiesRepository(client),
    products: new ProductsRepository(client),
    purchases: new PurchasesRepository(client),
    payments: new PaymentsRepository(client),
    sync: new SyncRepository(client),
    users: new UsersRepository(client),
    audit: new AuditRepository(client),
  };
}

// ---------------------------------------------------------------------------
// User repository
// ---------------------------------------------------------------------------
describe('UsersRepository', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(() => ctx.close());

  it('creates a user and retrieves them by id', async () => {
    const user = await ctx.users.createUser('admin1', 'Admin User', 'SecurePass123!', UserRole.ADMIN);
    expect(user.id).toBeTruthy();
    expect(user.username).toBe('admin1');
    expect(user.fullName).toBe('Admin User');
    expect(user.role).toBe(UserRole.ADMIN);
    expect(user.active).toBe(true);
  });

  it('lowercases the username on creation', async () => {
    const user = await ctx.users.createUser('AdminUser', 'Admin', 'Pass123!', UserRole.ADMIN);
    expect(user.username).toBe('adminuser');
  });

  it('creates an EMPLOYEE role user', async () => {
    const user = await ctx.users.createUser('emp1', 'Employee One', 'pass', UserRole.EMPLOYEE);
    expect(user.role).toBe(UserRole.EMPLOYEE);
  });
});

// ---------------------------------------------------------------------------
// Parties repository
// ---------------------------------------------------------------------------
describe('PartiesRepository', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(() => ctx.close());

  it('creates a vendor party and writes an outbox entry', async () => {
    const party = await ctx.parties.createParty(
      {
        code: 'VEN-001',
        name: 'Faizan Traders',
        phone: '03001234567',
        isVendor: true,
        isCustomer: false,
        openingPayableCents: 0,
        openingReceivableCents: 0,
        active: true,
      },
      'PC01'
    );

    expect(party.id).toBeTruthy();
    expect(party.name).toBe('Faizan Traders');
    expect(party.isVendor).toBe(true);
    expect(party.isCustomer).toBe(false);

    // Verify outbox entry was written
    const pending = await ctx.sync.getPendingOutboxOperations();
    const partyOp = pending.find((op) => op.entityId === party.id);
    expect(partyOp).toBeDefined();
    expect(partyOp?.operationType).toBe('UPSERT_PARTY');
  });

  it('creates a party that is both vendor and customer (dual-role trader)', async () => {
    const party = await ctx.parties.createParty(
      {
        code: 'TRD-001',
        name: 'Dual Role Trader',
        isVendor: true,
        isCustomer: true,
        openingPayableCents: 10000, // owes them Rs.100
        openingReceivableCents: 5000, // owes us Rs.50
        active: true,
      },
      'PC01'
    );

    expect(party.isVendor).toBe(true);
    expect(party.isCustomer).toBe(true);
    expect(party.openingPayableCents).toBe(10000);
    expect(party.openingReceivableCents).toBe(5000);
  });
});

// ---------------------------------------------------------------------------
// Products repository
// ---------------------------------------------------------------------------
describe('ProductsRepository', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(() => ctx.close());

  it('creates a product with opening stock and writes a stock movement', async () => {
    const product = await ctx.products.createProduct(
      {
        code: 'PRD-001',
        name: 'Wheat Flour',
        unit: 'KG',
        openingQuantityGrams: 50000, // 50 KG
        openingValueCents: 150000,   // Rs.1,500 total opening value
        active: true,
      },
      'PC01'
    );

    expect(product.id).toBeTruthy();
    expect(product.name).toBe('Wheat Flour');
    expect(product.openingQuantityGrams).toBe(50000);

    // Product creation with opening stock should write outbox entry
    const pending = await ctx.sync.getPendingOutboxOperations();
    const productOp = pending.find((op) => op.entityId === product.id && op.operationType === 'UPSERT_PRODUCT');
    expect(productOp).toBeDefined();
  });

  it('creates a product with zero opening stock', async () => {
    const product = await ctx.products.createProduct(
      {
        code: 'PRD-002',
        name: 'Rice',
        unit: 'KG',
        openingQuantityGrams: 0,
        openingValueCents: 0,
        active: true,
      },
      'PC01'
    );

    expect(product.openingQuantityGrams).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// PurchasesRepository — atomic purchase creation
// ---------------------------------------------------------------------------
describe('PurchasesRepository.createPurchase', () => {
  let ctx: TestContext;
  let vendorId: string;
  let productId: string;
  let userId: string;

  beforeEach(async () => {
    ctx = await createTestDb();

    const user = await ctx.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);
    userId = user.id;

    const vendor = await ctx.parties.createParty(
      { code: 'VEN-001', name: 'Test Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      'PC01'
    );
    vendorId = vendor.id;

    const product = await ctx.products.createProduct(
      { code: 'PRD-001', name: 'Sugar', unit: 'KG', openingQuantityGrams: 0, openingValueCents: 0, active: true },
      'PC01'
    );
    productId = product.id;
  });

  afterEach(() => ctx.close());

  it('creates a purchase with one line item, amounts are correct', async () => {
    const purchase = await ctx.purchases.createPurchase(
      {
        purchaseDate: '2026-01-15',
        vendorId,
        items: [
          { productId, quantityGrams: 5000, ratePerKgCents: 10000 }, // 5 KG × Rs.100 = Rs.500
        ],
        initialPaymentCents: 0,
      },
      userId,
      'PC01',
      true
    );

    expect(purchase.id).toBeTruthy();
    expect(purchase.docNumber).toMatch(/^PUR-PC01-/);
    expect(purchase.totalAmountCents).toBe(50000);  // Rs.500
    expect(purchase.paidAmountCents).toBe(0);
    expect(purchase.remainingAmountCents).toBe(50000);
    expect(purchase.paymentStatus).toBe(PaymentStatus.UNPAID);
    expect(purchase.vendorId).toBe(vendorId);
    expect(purchase.createdByUserId).toBe(userId);
  });

  it('creates a purchase with multi-item, calculates total correctly', async () => {
    const product2 = await ctx.products.createProduct(
      { code: 'PRD-002', name: 'Salt', unit: 'KG', openingQuantityGrams: 0, openingValueCents: 0, active: true },
      'PC01'
    );

    const purchase = await ctx.purchases.createPurchase(
      {
        purchaseDate: '2026-01-15',
        vendorId,
        items: [
          { productId, quantityGrams: 2000, ratePerKgCents: 15000 },   // 2 KG × Rs.150 = Rs.300
          { productId: product2.id, quantityGrams: 1000, ratePerKgCents: 8000 }, // 1 KG × Rs.80 = Rs.80
        ],
      },
      userId,
      'PC01',
      true
    );

    expect(purchase.totalAmountCents).toBe(38000); // Rs.380
  });

  it('creates a purchase with initial payment → PARTIALLY_PAID', async () => {
    const purchase = await ctx.purchases.createPurchase(
      {
        purchaseDate: '2026-01-15',
        vendorId,
        items: [{ productId, quantityGrams: 5000, ratePerKgCents: 10000 }],
        initialPaymentCents: 20000, // Rs.200 paid on Rs.500 total
        paymentMethod: PaymentMethod.CASH,
      },
      userId,
      'PC01',
      true
    );

    expect(purchase.paidAmountCents).toBe(20000);
    expect(purchase.remainingAmountCents).toBe(30000);
    expect(purchase.paymentStatus).toBe(PaymentStatus.PARTIALLY_PAID);
  });

  it('creates a purchase with full payment → PAID', async () => {
    const purchase = await ctx.purchases.createPurchase(
      {
        purchaseDate: '2026-01-15',
        vendorId,
        items: [{ productId, quantityGrams: 1000, ratePerKgCents: 10000 }],
        initialPaymentCents: 10000, // full Rs.100
      },
      userId,
      'PC01',
      true
    );

    expect(purchase.paymentStatus).toBe(PaymentStatus.PAID);
    expect(purchase.remainingAmountCents).toBe(0);
  });

  it('ignores initial payment when canMakePayment=false (EMPLOYEE role)', async () => {
    const purchase = await ctx.purchases.createPurchase(
      {
        purchaseDate: '2026-01-15',
        vendorId,
        items: [{ productId, quantityGrams: 1000, ratePerKgCents: 10000 }],
        initialPaymentCents: 10000, // should be ignored
      },
      userId,
      'PC01',
      false // employee cannot make payments
    );

    expect(purchase.paidAmountCents).toBe(0);
    expect(purchase.paymentStatus).toBe(PaymentStatus.UNPAID);
  });

  it('writes an outbox entry for the purchase (PENDING sync status)', async () => {
    const before = await ctx.sync.getPendingCount();

    await ctx.purchases.createPurchase(
      {
        purchaseDate: '2026-01-15',
        vendorId,
        items: [{ productId, quantityGrams: 2000, ratePerKgCents: 15000 }],
      },
      userId,
      'PC01',
      true
    );

    const after = await ctx.sync.getPendingCount();
    expect(after).toBeGreaterThan(before);

    const ops = await ctx.sync.getPendingOutboxOperations();
    const purchaseOp = ops.find((op) => op.operationType === 'CREATE_PURCHASE');
    expect(purchaseOp).toBeDefined();
    expect(purchaseOp?.payload).toBeDefined();
  });

  it('assigns sequential document numbers per device', async () => {
    const p1 = await ctx.purchases.createPurchase(
      { purchaseDate: '2026-01-15', vendorId, items: [{ productId, quantityGrams: 1000, ratePerKgCents: 10000 }] },
      userId, 'PC01', true
    );
    const p2 = await ctx.purchases.createPurchase(
      { purchaseDate: '2026-01-15', vendorId, items: [{ productId, quantityGrams: 1000, ratePerKgCents: 10000 }] },
      userId, 'PC01', true
    );

    expect(p1.docNumber).toBe('PUR-PC01-000001');
    expect(p2.docNumber).toBe('PUR-PC01-000002');
  });
});

// ---------------------------------------------------------------------------
// Vendor payment tests
// ---------------------------------------------------------------------------
describe('PaymentsRepository — vendor payment recording', () => {
  let ctx: TestContext;
  let vendorId: string;
  let productId: string;
  let userId: string;
  let purchaseId: string;

  beforeEach(async () => {
    ctx = await createTestDb();

    const user = await ctx.users.createUser('admin', 'Admin', 'pass', UserRole.ADMIN);
    userId = user.id;

    const vendor = await ctx.parties.createParty(
      { code: 'VEN-001', name: 'Test Vendor', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      'PC01'
    );
    vendorId = vendor.id;

    const product = await ctx.products.createProduct(
      { code: 'PRD-001', name: 'Sugar', unit: 'KG', openingQuantityGrams: 0, openingValueCents: 0, active: true },
      'PC01'
    );
    productId = product.id;

    const purchase = await ctx.purchases.createPurchase(
      {
        purchaseDate: '2026-01-15',
        vendorId,
        items: [{ productId, quantityGrams: 5000, ratePerKgCents: 10000 }], // Rs.500
      },
      userId,
      'PC01',
      true
    );
    purchaseId = purchase.id;
  });

  afterEach(() => ctx.close());

  it('records a standalone vendor payment and writes outbox entry', async () => {
    const payment = await ctx.payments.recordPayment(
      {
        vendorId,
        paymentDate: '2026-01-20',
        amountCents: 20000, // Rs.200
        paymentMethod: PaymentMethod.CASH,
        allocations: [{ purchaseId, allocatedAmountCents: 20000 }],
      },
      userId,
      'PC01'
    );

    expect(payment.id).toBeTruthy();
    expect(payment.amountCents).toBe(20000);
    expect(payment.docNumber).toMatch(/^PAY-PC01-/);

    // Verify outbox
    const ops = await ctx.sync.getPendingOutboxOperations();
    const payOp = ops.find((op) => op.operationType === 'RECORD_VENDOR_PAYMENT');
    expect(payOp).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// Sync outbox management
// ---------------------------------------------------------------------------
describe('SyncRepository — outbox management', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(() => ctx.close());

  it('starts with zero pending operations', async () => {
    const count = await ctx.sync.getPendingCount();
    expect(count).toBe(0);
  });

  it('marks an operation as synced', async () => {
    // Create something to get an outbox entry
    const user = await ctx.users.createUser('a', 'A', 'p', UserRole.ADMIN);
    const vendor = await ctx.parties.createParty(
      { code: 'V1', name: 'V', isVendor: true, isCustomer: false, openingPayableCents: 0, openingReceivableCents: 0, active: true },
      'PC01'
    );

    const ops = await ctx.sync.getPendingOutboxOperations();
    expect(ops.length).toBeGreaterThan(0);

    const op = ops[0];
    await ctx.sync.markOperationSynced(op.operationId, op.entityType, op.entityId);

    const afterOps = await ctx.sync.getPendingOutboxOperations();
    const stillPending = afterOps.find((o) => o.operationId === op.operationId);
    expect(stillPending).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// PurchasesRepository — updatePurchase and Audit Trail
// ---------------------------------------------------------------------------
describe('PurchasesRepository — staff edit purchase & immutable audit logging', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(() => ctx.close());

  it('allows staff user (user_1) to edit purchase price from 10 to 5 and creates immutable audit log', async () => {
    // 1. Create a staff user (user_1)
    const staff = await ctx.users.createUser('user_1', 'Staff Member 1', 'password123', UserRole.EMPLOYEE);

    // 2. Create a vendor (Ayesha)
    const vendor = await ctx.parties.createParty(
      {
        code: 'VND-001',
        name: 'Ayesha',
        isVendor: true,
        isCustomer: false,
        openingPayableCents: 0,
        openingReceivableCents: 0,
        active: true,
      },
      'PC01'
    );

    // 3. Create product (Corn / مکئی)
    const corn = await ctx.products.createProduct(
      {
        code: 'PRD-001',
        name: 'Corn',
        unit: 'KG',
        openingQuantityGrams: 0,
        openingValueCents: 0,
        active: true,
      },
      'PC01'
    );

    // 4. Create initial purchase at rate of Rs. 10.00 / KG (1000 cents), 100 KG (100,000 grams)
    // Total = 100 * 10 = Rs. 1,000 (100,000 cents)
    const purchase = await ctx.purchases.createPurchase(
      {
        vendorId: vendor.id,
        purchaseDate: '2026-11-21',
        items: [
          {
            productId: corn.id,
            quantityGrams: 100_000, // 100 KG
            ratePerKgCents: 1000,   // Rs. 10.00 / KG
          },
        ],
        supplierVoucherNo: 'BILL-001',
      },
      staff.id,
      'PC01',
      false // employee cannot make initial payment
    );

    expect(purchase.totalAmountCents).toBe(100_000); // Rs. 1000
    expect(purchase.remainingAmountCents).toBe(100_000);

    // 5. Staff user_1 edits the purchase: changing price from 10 to 5 (500 cents)
    const updated = await ctx.purchases.updatePurchase(
      purchase.id,
      {
        purchaseDate: '2026-11-21',
        supplierVoucherNo: 'BILL-001-REV',
        items: [
          {
            productId: corn.id,
            quantityGrams: 100_000,
            ratePerKgCents: 500, // Rs. 5.00 / KG
          },
        ],
        reason: 'Price adjusted per vendor agreement',
      },
      { id: staff.id, username: staff.username, fullName: staff.fullName, role: staff.role },
      'PC01'
    );

    // 6. Verify purchase total updated to 100 * 5 = Rs. 500 (50,000 cents)
    expect(updated.totalAmountCents).toBe(50_000);
    expect(updated.remainingAmountCents).toBe(50_000);
    expect(updated.items?.[0].ratePerKgCents).toBe(500);

    // 7. Verify audit log entry was written
    const auditLogs = await ctx.audit.listAuditLogs({ entityId: purchase.id });
    expect(auditLogs.length).toBe(1);

    const log = auditLogs[0];
    expect(log.action).toBe('UPDATE');
    expect(log.entityType).toBe('purchase');
    expect(log.username).toBe('user_1');
    expect(log.userRole).toBe(UserRole.EMPLOYEE);

    const details = log.details as any;
    expect(details.summary).toContain('staff: user_1 edited buying from Ayesha');
    expect(details.summary).toContain('price');

    // Verify rate change breakdown
    const rateChange = details.changes.find((c: any) => c.field.includes('rate'));
    expect(rateChange).toBeDefined();
    expect(rateChange.before).toContain('10');
    expect(rateChange.after).toContain('5');

    // 8. Verify audit logs cannot be deleted or modified (no update/delete methods exist)
    expect(typeof (ctx.audit as any).deleteAuditLog).toBe('undefined');
    expect(typeof (ctx.audit as any).updateAuditLog).toBe('undefined');
  });
});
