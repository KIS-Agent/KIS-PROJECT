# System Architecture Specification

## 1. Architectural Philosophy

The application is architected around the following core principles:
1. **Offline-First by Design**: The local SQLite database is the authoritative operational data source for the client. Business transactions succeed immediately regardless of internet connectivity.
2. **Deterministic Exact Math**: Zero floating-point representation for money or weights. Currency is held in integer minor units (cents/paisa), and weights in integer grams.
3. **Hardened Process Separation**: The React renderer operates under zero-trust assumptions. It has no direct access to Node.js, the filesystem, or SQLite. All communication flows through typed Electron IPC with parameter validation.
4. **Strict Multi-Tier Authorization**: Permissions are enforced in the React UI, Electron IPC dispatch, local application repositories, the REST API, and sync change-log streaming.

---

## 2. Process & Boundary Diagram

```mermaid
graph TD
    subgraph "Desktop Client"
        subgraph "Renderer Process (Chromium)"
            UI[React 18 + Tailwind UI]
            Hooks[React Hooks & Forms]
            SyncCtx[Sync Context & Badge]
        end

        subgraph "Electron Main Process (Node.js)"
            Preload[Typed Preload Bridge / ContextBridge]
            IPC[IPC Request Router & RBAC Validation]
            SyncWorker[Background Sync Worker Engine]
            BackupMgr[Automated Backup Manager]
            Repos[Local Domain Repositories]
            LocalDB[(Local SQLite Database via @libsql)]
        end
    end

    subgraph "Central Cloud Infrastructure"
        subgraph "API Server (Fastify LTS)"
            AuthRoutes[Auth & Enrollment Endpoints]
            SyncRoutes[Push / Pull Endpoints]
            SyncEngine[Central Sync Engine & Reconciler]
        end

        subgraph "Relational Store"
            CentralDB[(PostgreSQL Central Database)]
        end
    end

    UI -->|window.electronAPI| Preload
    Preload -->|ipcRenderer.invoke| IPC
    IPC --> Repos
    Repos --> LocalDB
    SyncWorker --> Repos
    SyncWorker -->|HTTPS TLS 1.3| SyncRoutes
    SyncRoutes --> SyncEngine
    SyncEngine --> CentralDB
```

---

## 3. Monorepo Domain Layering

### 1. `@inventory/shared`
- Contains common domain contracts, enumeration types (`UserRole`, `PaymentStatus`, `MovementType`, `OperationType`, `ConflictStatus`).
- Provides integer conversion functions (`decimalToCents`, `centsToDecimal`, `kgToGrams`, `gramsToKg`).
- Houses collision-resistant document ID generation formats (`PUR-PC01-000001`).
- Contains Zod validation schemas for all inputs.

### 2. `@inventory/business-rules`
- Encapsulates domain logic isolated from databases and transport mechanisms.
- Calculates Weighted Average Cost (WAC) per KG upon arrival of new purchase batches.
- Computes Gross Profit (`Revenue - COGS`) and Net Profit (`Gross Profit - Operating Expenses`).
- Contains role-based permission evaluation functions (`hasPermission(role, action)`).

### 3. `@inventory/database-local`
- Manages the local SQLite database via `@libsql/client` and Drizzle ORM.
- Contains the SQLite DDL migration runner.
- Implements atomic repositories:
  - `PartiesRepository` (Vendors, Customers, Dual-role Traders)
  - `ProductsRepository` (Catalog, Opening stock, Stock summaries)
  - `PurchasesRepository` (Multi-item vouchers, stock movements, vendor liability, initial payment)
  - `PaymentsRepository` (Vendor payments & multi-purchase allocations)
  - `SalesRepository` (Multi-item sales, stock decrements, customer receivables, sale expenses)
  - `ReceiptsRepository` (Customer payment collections & sale allocations)
  - `ExpensesRepository` (Shop expense vouchers with standard/custom categories)
  - `StockRepository` (Audit movement ledger & physical adjustments)
  - `ReportsRepository` (Financial P&L, balance summaries, cash flow)
  - `SyncRepository` (Transactional outbox, sync cursors, conflict queue)
  - `UsersRepository` (Scrypt-hashed local credential verification)

### 4. `@inventory/database-server`
- Manages PostgreSQL schemas and DDL migrations.
- Houses `CentralSyncEngine`: handles transactional push, idempotency verification via `processed_operations`, role-based sync filtering, and change-log revision sequencing.

### 5. `apps/api`
- Fastify LTS backend providing JWT authentication, device enrollment, and high-performance push/pull synchronization endpoints.

### 6. `apps/desktop`
- Secure Electron container with Vite + React 18, Tailwind CSS, TanStack Table, React Hook Form, and Lucide icons.
