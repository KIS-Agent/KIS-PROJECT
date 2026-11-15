# Security, Authentication and Authorization Specification

## 1. Security Architecture Principles

- **Zero-Trust Renderer**: The UI layer possesses no execution privileges. All access to disk, SQLite, and network sync APIs is gated behind a typed Electron `contextBridge`.
- **Argon2 / Scrypt Password Hashing**: Passwords are never stored in plain text. Desktop offline authentication uses Scrypt with random 16-byte salts; the central server uses standard secure password hashing.
- **Strict Role-Based Access Control (RBAC)**: Enforced in React routing, IPC request dispatching, local repository execution, server API endpoints, and sync change streaming.

---

## 2. Role Permissions Matrix

| Feature / Domain Module | ADMIN | EMPLOYEE | Notes |
| :--- | :---: | :---: | :--- |
| **Login / Local Session** | Yes | Yes | Supports offline authentication with cached credentials |
| **Buying (Purchases)** | Full | Create / View Own | Employees can enter purchases and view authorized history |
| **Initial Purchase Payment** | Yes | No | Employees cannot make payment allocations on purchases |
| **Vendor Management** | Full | Lookup Only | Employees can only query vendors needed for purchase entry |
| **Vendor Payments & Balances**| Full | No | Payables and balances are hidden from employees |
| **Selling (Sales)** | Full | No | Completely isolated from employee interface & IPC |
| **Customers & Receivables** | Full | No | Completely isolated from employee interface & IPC |
| **Dukan Shop Expenses** | Full | No | Shop operating expenses are strictly administrative |
| **Cashbook Ledger** | Full | No | Cash-in and cash-out ledgers are administrative only |
| **Financial P&L Reports** | Full | No | Profit, valuation, and balance reports are administrative |
| **Employee User Management** | Full | No | Admin can create and deactivate staff accounts |
| **Sync Conflicts Review** | Full | No | Conflict resolution is restricted to admin |
| **Settings & Database Backup**| Full | No | Backups and system settings are administrative only |

---

## 3. Electron Hardening & IPC Guarding

In `electron/ipc-handlers.ts`, every IPC invocation verifies the active session role:

```typescript
if (!hasPermission(currentUser.role, 'sales:read')) {
  throw new Error(`Unauthorized: Role ${currentUser.role} cannot perform sales:read`);
}
```

Preload script exposes an immutable, sanitized API:
- `nodeIntegration: false`
- `contextIsolation: true`
- `sandbox: true`

---

## 4. Offline Revocation Limitations

When a device is revoked on the central server:
1. Online sync is rejected immediately (`HTTP 401 / Device Revoked`).
2. If the employee laptop remains disconnected from the internet, local offline credentials remain valid until the **Offline Authorization Expiry** threshold (default: 7 days without server sync).
3. Once the expiry window lapses, the desktop client locks itself until connectivity is re-established.
