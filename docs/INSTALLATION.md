# Installation and Setup Guide

This guide covers setting up the development environment, running the services, and building the desktop installer.

---

## 1. System Requirements

- **Operating System**: Windows 10/11 (64-bit)
- **Node.js**: v20.x or v22.x LTS (compatible with Node 26+)
- **Package Manager**: `pnpm` v9 or v10
- **Database (Central Server)**: PostgreSQL 14+ with `uuid-ossp` or native UUID support

---

## 2. Clone and Dependency Installation

```bash
git clone <repository_url>
cd InventoryManagement

# Install all workspace dependencies cleanly
pnpm install
```

---

## 3. Environment Configuration

### Central API Server (`apps/api/.env`)
Copy the sample environment configuration:
```env
PORT=3000
HOST=0.0.0.0
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/inventory_central
JWT_SECRET=enterprise_super_secret_jwt_key_min_32_chars_long!
```

### Desktop Application
The desktop application automatically initializes its local SQLite database in the Windows user profile folder:
`%APPDATA%\Enterprise Inventory Management\inventory.db`

In development mode, it uses the local directory or memory if configured.

---

## 4. Database Setup & Migration

### Central PostgreSQL Setup
Create the PostgreSQL database:
```sql
CREATE DATABASE inventory_central;
```
When `apps/api` starts, it automatically executes `runPostgresMigrations()`, creating all required tables, foreign keys, indexes, and initial sequence generators without manual SQL scripts.

### Local SQLite Database
The SQLite database automatically runs its schema migration upon desktop launch via `runSQLiteMigrations()`.

---

## 5. Running the Application in Development

### Terminal 1: Run Central API Server
```bash
pnpm --filter @inventory/api dev
```
The server will start listening at `http://localhost:3000`.

### Terminal 2: Run Electron Desktop App
```bash
pnpm --filter @inventory/desktop dev
```
Vite will launch the hot-reloading React renderer, and Electron will open the desktop application window.

---

## 6. Running the Automated Test Suite

Run the full end-to-end test suite:
```bash
pnpm test
```
The test suite validates:
1. Exact integer arithmetic, rounding, conversions between KG/grams and Currency/cents.
2. Atomic local SQLite database transactions, ledger entries, and outbox buffering.
3. Multi-device synchronization, idempotency, duplicate protection, role-filtered pull, and conflict handling.
