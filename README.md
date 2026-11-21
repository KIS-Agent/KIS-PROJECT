# Enterprise Trade — Offline-First Inventory, Purchasing, Sales & Financial Management Desktop Application

A complete, enterprise-grade Windows desktop application built for wholesale, retail, and commodities trading businesses. Designed with **kilogram (KG) & gram weight precision** and **integer minor-unit currency math** to eliminate any floating-point discrepancies in accounting.

The system is **fully offline-first**: all operational transactions (buying, selling, payments, receipts, expenses, stock movements) are processed and committed locally in SQLite, then automatically synchronized with a central PostgreSQL instance via a durable transactional outbox when network connectivity is present.

---

## Architecture Overview

```
                                      +-------------------------------+
                                      |   Central Backend (Fastify)   |
                                      |    PostgreSQL + Drizzle ORM   |
                                      +---------------+---------------+
                                                      ^
                                    HTTPS Push/Pull   |  Incremental Cursors
                                  Sync Protocol (JWT) |  Idempotent Operations
                                                      v
                        +---------------------------------------------+
                        |      Windows Desktop Client (Electron)      |
                        |                                             |
                        |  +---------------------------------------+  |
                        |  |       React 18 + Vite UI              |  |
                        |  |       Tailwind CSS + Lucide + Forms   |  |
                        |  +-------------------+-------------------+  |
                        |                      | ContextBridge IPC    |
                        |  +-------------------v-------------------+  |
                        |  |       Electron Main Process           |  |
                        |  |   - Typed IPC Security Barrier        |  |
                        |  |   - Background Sync Worker Engine     |  |
                        |  |   - Automated DB Backup Manager       |  |
                        |  +-------------------+-------------------+  |
                        |                      | LibSQL Driver        |
                        |  +-------------------v-------------------+  |
                        |  |      Local SQLite Database            |  |
                        |  |      Atomic Business Transactions     |  |
                        |  |      Transactional Outbox Table       |  |
                        |  +---------------------------------------+  |
                        +---------------------------------------------+
```

---

## Monorepo Package Structure

```text
inventory-management/
├── apps/
│   ├── desktop/              # Electron Main, Preload & React Vite Renderer
│   │   ├── electron/         # Main process, typed IPC handlers, sync worker, backup manager
│   │   └── src/              # React pages, UI components, state contexts, routing
│   └── api/                  # Fastify LTS REST API & Central PostgreSQL Sync Server
│       └── src/              # Auth routes, device enrollment, push/pull endpoints
├── packages/
│   ├── shared/               # Enums, types, Zod schemas, gram/cent conversion math
│   ├── business-rules/       # WAC costing, profit formulas, permission checks, stock logic
│   ├── database-local/       # SQLite schema, migration runner, atomic repositories
│   └── database-server/      # PostgreSQL schema, migration runner, CentralSyncEngine
├── tests/                    # Vitest integration test suite (local DB, calculations, multi-device sync)
└── docs/                     # Comprehensive engineering and deployment documentation
```

---

## Key Features

1. **Exact Precision Math**:
   - Currency: Stored strictly in integer minor units (`paisa`/`cents`). Rs. 100.50 is stored as `10050`.
   - Weight: Stored in integer grams. 1.250 KG is stored as `1250` grams.
   - Line Totals: `Math.round((quantityGrams * ratePerKgCents) / 1000)`.
2. **Role-Based Access Control (RBAC)**:
   - `ADMIN`: Full access to buying, selling, cashbook, vendor liabilities, customer receivables, profit reports, employee accounts, conflicts, and settings.
   - `EMPLOYEE`: Access restricted strictly to purchasing entry, vendor selections, and product lookups. Isolated from sales, receipts, profit reports, and financial dashboards at the UI, IPC, and sync change-log levels.
3. **Offline-First Synchronization Engine**:
   - Local transactional outbox pattern commits business data and sync operations atomically.
   - Server-side idempotency (`processed_operations` log) prevents duplicate ledger entries.
   - Central stock reconciliation and conflict detection.
   - Revision-based durable cursors with role-filtered change delivery.
4. **Local Backup & Restoration**:
   - Automatic rotating SQLite backups on startup, pre-sync, and scheduled intervals.
   - AES-256 encrypted archive export and one-click restoration with schema validation.

---

## Quick Start (Development)

### Prerequisites
- Node.js LTS (v20+ or v22+)
- pnpm (v9+ or v10+)
- PostgreSQL 14+ (required for the central API; desktop runs fully offline without it)
- Windows 10/11 x64

### 1. Installation
```bash
git clone <repo-url>
cd InventoryManagement
pnpm install
```

### 2. Build All Packages
```bash
pnpm -r run build
```

### 3. Run Automated Tests
```bash
pnpm test
```
*77/77 tests passing (calculations, local SQLite atomic repositories, and multi-device sync with in-memory Postgres).*

### 4. Configure PostgreSQL (required for the API)

**Option A — Automated setup (recommended)**
```powershell
# Run from an elevated (Administrator) PowerShell in the project root:
.\scripts\setup-postgres.ps1
```
This script will:
1. Prompt for your PostgreSQL `postgres` user password
2. Create the `inventory_central` database if it doesn't exist
3. Write the correct `DATABASE_URL` into `.env` automatically

**Option B — Manual setup**
1. Open `C:\Projects\InventoryManagement\.env`
2. Replace the `DATABASE_URL` line:
   ```env
   DATABASE_URL=postgresql://postgres:YourActualPassword@localhost:5432/inventory_central
   ```
3. Create the database in psql or pgAdmin:
   ```sql
   CREATE DATABASE inventory_central;
   ```

### 5. Start the Application
- **Central API Server** (requires PostgreSQL):
  ```bash
  pnpm --filter @inventory/api dev
  ```
  Starts on `http://localhost:4000`. On first run, schema migration runs automatically.

- **Desktop Application** (fully offline without API):
  ```bash
  pnpm --filter @inventory/desktop dev
  ```
  Opens the Electron window. On first launch you will be prompted with the **First-Run Setup** wizard to create your business profile and initial administrator account. No default passwords are ever shipped.

### 6. First-Run Setup Flow
When the desktop app starts for the first time (empty local database), it shows the **Setup** modal:

| Field | Example |
|---|---|
| Trading Business Name | `Al-Madina Trading Co.` |
| Admin Full Name | `Mohammad Faizan` |
| Admin Username | `admin` |
| Master Password (min 8 chars) | *(your secure choice)* |
| Terminal Device Code | `PC01` |
| Device Name / Location | `Main Counter PC` |

> **Important:** Store the administrator password securely. There is no "forgot password" for local offline accounts.

---

## Documentation Links
- [Installation Guide](file:///c:/Projects/InventoryManagement/docs/INSTALLATION.md)
- [System Architecture](file:///c:/Projects/InventoryManagement/docs/ARCHITECTURE.md)
- [Database Schema & Costing Models](file:///c:/Projects/InventoryManagement/docs/DATABASE.md)
- [Offline-First Sync Protocol](file:///c:/Projects/InventoryManagement/docs/SYNC_PROTOCOL.md)
- [Security & Access Control](file:///c:/Projects/InventoryManagement/docs/SECURITY.md)
- [Automated Testing Strategy](file:///c:/Projects/InventoryManagement/docs/TESTING.md)
- [Windows NSIS Deployment](file:///c:/Projects/InventoryManagement/docs/DEPLOYMENT.md)
- [Backup & Disaster Recovery](file:///c:/Projects/InventoryManagement/docs/BACKUP_RESTORE.md)
