# Automated Testing Specification

## 1. Test Suite Architecture

The system utilizes Vitest for high-speed, deterministic automated testing across business math, local atomic database transactions, and multi-device distributed synchronization.

```text
tests/
├── calculations.test.ts       # 46 tests: minor unit conversions, line totals, WAC, gross/net profit
├── local-db.test.ts           # 17 tests: atomic SQLite operations, purchase batches, outbox entries
└── sync-multi-device.test.ts  # 14 tests: multi-client simulation, idempotency, role-filtering, conflict detection
```

---

## 2. Test Execution Command

Run the complete test suite:
```bash
pnpm test
```

### Coverage Summary
- **Calculations Suite (`calculations.test.ts`)**:
  - `decimalToCents`: Floating-point imprecision handling (e.g. `0.1 + 0.2 = 0.30`).
  - `kgToGrams`: Sub-gram rounding and string parsing.
  - `calculateLineTotalCents`: Formula verification $(g \times \text{rate}) / 1000$.
  - `calculatePurchaseTotals`: Line item aggregation, partial and full payment allocation.
  - `calculateSaleTotals`: Multi-item summation, direct sale-specific expenses.
  - `calculateWeightedAverageCost`: Inventory valuation blending across incoming batches.
  - `calculateGrossProfit` & `calculateNetProfit`: Revenue, COGS, and operating expenses.

- **Local Database Suite (`local-db.test.ts`)**:
  - Users CRUD with scrypt password verification.
  - Vendor & Customer creation with automatic outbox write.
  - Dual-role trading partner setup.
  - Atomic purchase voucher creation with simultaneous stock movements, vendor liability ledger insertion, and outbox buffering.
  - Sequential document number formatting (`PUR-PC01-000001`).

- **Multi-Device Synchronization Suite (`sync-multi-device.test.ts`)**:
  - Simulates Device 1 (PC01), Device 2 (PC02), and Central PostgreSQL using `pg-mem`.
  - Offline creation on Device 1 pushed to central server.
  - Incremental pull from revision cursors by Device 2.
  - Duplicate push idempotency verification (lost acknowledgment handling).
  - Employee sync filtering: asserts that sales, customer receipts, and financial change log entries are never returned to employee devices.
  - Employee push authorization: verifies rejection of forbidden operation types.
