# Offline-First Synchronization Protocol Specification

## 1. Synchronization Architecture

The synchronization engine enables clients to operate indefinitely without network connectivity while guaranteeing eventual consistency, idempotency, and data security upon reconnection.

```mermaid
sequenceDiagram
    participant App as Desktop UI / SQLite
    participant Outbox as sync_outbox (Local)
    participant Worker as Sync Worker (Electron)
    participant Server as Central API (Fastify)
    participant PG as PostgreSQL Central

    Note over App,Outbox: User records purchase offline
    App->>Outbox: Atomic Commit (Business Record + Outbox Entry)
    Note over Worker: Internet connectivity detected

    Worker->>Outbox: Read pending operations (FIFO)
    Worker->>Server: POST /sync/push (JWT + batch operations)
    Server->>PG: BEGIN TRANSACTION
    Server->>PG: Check processed_operations (Idempotency)
    Server->>PG: Apply entity mutation + Append server_change_log
    Server->>PG: COMMIT
    Server-->>Worker: HTTP 200 [{ opId, status: "ACCEPTED", revision }]
    Worker->>Outbox: UPDATE status='SYNCED'

    Worker->>Server: GET /sync/pull?since={lastRevision}
    Server->>PG: SELECT changes WHERE revision > lastRevision (Filter by Role)
    Server-->>Worker: HTTP 200 { changes, highestRevision, hasMore }
    Worker->>App: Apply remote mutations to local SQLite
    Worker->>App: UPDATE sync_cursors SET last_pulled_revision = highestRevision
```

---

## 2. Transactional Outbox Pattern

Every state-modifying repository write commits the entity change and its corresponding `sync_outbox` record inside a single atomic SQLite batch transaction:

```sql
BEGIN TRANSACTION;
-- 1. Insert business transaction
INSERT INTO purchases (...) VALUES (...);
-- 2. Insert line items
INSERT INTO purchase_items (...) VALUES (...);
-- 3. Insert stock movements
INSERT INTO stock_movements (...) VALUES (...);
-- 4. Insert durable outbox record
INSERT INTO sync_outbox (
  id, operation_id, device_id, operation_type, entity_type,
  entity_id, payload, attempts, status, created_at
) VALUES (?, ?, ?, 'CREATE_PURCHASE', 'purchase', ?, ?, 0, 'PENDING', ?);
COMMIT;
```

---

## 3. Server-Side Idempotency Guarantee

Every pushed operation carries a client-generated UUID `operationId`. The server tracks all processed operations in a unique ledger:

```sql
CREATE TABLE processed_operations (
  id UUID PRIMARY KEY,
  operation_id VARCHAR(100) NOT NULL UNIQUE,
  device_id VARCHAR(50) NOT NULL,
  operation_type VARCHAR(50) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  result_status VARCHAR(30) NOT NULL
);
```

When an operation is received:
1. The server checks `processed_operations` for `op.operationId`.
2. If found, the server immediately returns `{ status: 'DUPLICATE' }` and skips applying mutations.
3. This handles network drops during server-to-client acknowledgment transmission (lost ACK scenario).

---

## 4. Role-Filtered Synchronization Streams

To uphold the privacy of business finances, sync streams are strictly filtered at the database change log:

- When an entity mutation occurs on the server, a row is appended to `server_change_log`:
  ```sql
  INSERT INTO server_change_log (
    entity_type, entity_id, operation_type, payload,
    visibility_role, origin_device_id, created_at
  ) VALUES ($1, $2, $3, $4, $5, $6, NOW());
  ```
- Operations involving `sales`, `customer_receipts`, `shop_expenses`, or `cashbook` entries are labeled with `visibility_role = 'ADMIN'`.
- When an `EMPLOYEE` device queries `GET /sync/pull`, the server automatically filters queries:
  ```sql
  SELECT * FROM server_change_log 
  WHERE revision > $1 AND visibility_role = 'EMPLOYEE';
  ```
- Confidential records **never leave the central database** towards an employee device.

---

## 5. Conflict Resolution Strategy

### Stock Overselling Conflicts
If two devices offline sell the same physical inventory:
1. Device 1 syncs first: Central inventory decreases, stock movement accepted.
2. Device 2 syncs later: Central sync engine detects that `current_stock < requested_sale_quantity`.
3. Device 2's sale operation is marked as `status: 'CONFLICT'`, and recorded in `sync_conflicts`.
4. The administrator receives a visual prompt in the **Sync Conflicts** panel with options:
   - Accept physical negative inventory balance.
   - Adjust sale quantity.
   - Cancel the conflicting sale voucher.
