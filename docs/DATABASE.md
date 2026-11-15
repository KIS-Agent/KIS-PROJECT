# Database Architecture & Costing Specification

## 1. Storage & Schema Philosophy

The system uses a **symmetrical dual-database architecture**:
- **Client (SQLite via `@libsql/client`)**: Local write-optimized store providing offline autonomy, zero-latency user queries, and an atomic transactional outbox.
- **Server (PostgreSQL)**: Scalable multi-tenant central repository maintaining the canonical audit ledger and global revision counter.

---

## 2. Entity Relational Schemas

### Master Data Entities
- **Parties (`parties`)**:
  Represents vendors, customers, or dual-role trading partners.
  - `id`: UUID (Primary Key)
  - `code`: Unique business identifier (e.g., `VEN-001`, `CUST-001`)
  - `name`: Trading business name
  - `phone`, `address`, `notes`: Optional contact metadata
  - `is_vendor`: Boolean flag (can supply goods)
  - `is_customer`: Boolean flag (can buy goods)
  - `opening_payable_cents`: What we owed them at start of system use
  - `opening_receivable_cents`: What they owed us at start of system use
  - `active`: Soft-deletion status

- **Products (`products`)**:
  - `id`: UUID (Primary Key)
  - `code`: Unique product identifier (e.g., `PRD-001`)
  - `name`: Product display name (e.g., "Wheat Flour Fine Grade")
  - `sku`: Barcode or manufacturer SKU
  - `unit`: Default measurement unit (defaults to `KG`)
  - `opening_quantity_grams`: Opening stock held in integer grams
  - `opening_value_cents`: Total opening inventory valuation in minor units
  - `reorder_threshold_grams`: Minimum stock warning threshold

---

### Transactional Documents & Movements

- **Purchases (`purchases`) & Items (`purchase_items`)**:
  - `id`: UUID
  - `doc_number`: Collision-resistant document code (e.g., `PUR-PC01-000001`)
  - `purchase_date`: ISO string format `YYYY-MM-DD`
  - `vendor_id`: Foreign key referencing `parties(id)`
  - `total_amount_cents`: Sum of calculated line items
  - `paid_amount_cents`: Sum of allocated payments
  - `remaining_amount_cents`: Outstanding payable balance
  - `payment_status`: `UNPAID` | `PARTIALLY_PAID` | `PAID`
  - `line_items`: Each record stores `product_id`, `quantity_grams`, `rate_per_kg_cents`, and `line_total_cents`.

- **Sales (`sales`) & Items (`sale_items`) & Expenses (`sale_expenses`)**:
  - `id`: UUID
  - `doc_number`: Format `SAL-PC01-000001`
  - `customer_id`: Foreign key referencing `parties(id)`
  - `subtotal_cents`: Total of items sold
  - `total_expense_cents`: Direct sale costs (freight, loading, carriage)
  - `total_amount_cents`: `subtotal_cents + total_expense_cents`
  - `received_amount_cents`: Initial cash or bank receipt recorded
  - `remaining_amount_cents`: Outstanding receivable balance

- **Auditable Stock Movements (`stock_movements`)**:
  Every change in inventory creates an immutable movement record:
  - `id`: UUID
  - `product_id`: Referenced product
  - `movement_type`: `OPENING` | `PURCHASE` | `SALE` | `PURCHASE_RETURN` | `SALE_RETURN` | `ADJUSTMENT`
  - `quantity_grams`: Positive for stock inflow, negative for stock outflow
  - `unit_cost_cents`: Acquisition or sale rate per KG
  - `reference_doc_type`, `reference_doc_id`, `reference_doc_no`: Full traceability back to the initiating voucher.

---

## 3. Inventory Valuation & Profitability Modeling

### Weighted Average Cost (WAC) Formula
When new inventory arrives via purchase, the product's average acquisition cost is recalculated as:

$$\text{New Average Cost per KG} = \frac{(\text{Current Stock Grams} \times \text{Current Cost}) + (\text{Incoming Grams} \times \text{Incoming Rate})}{\text{Current Stock Grams} + \text{Incoming Grams}}$$

All calculations use integer math:
```typescript
export function calculateWeightedAverageCost(
  currentStockGrams: number,
  currentAvgCostPerKgCents: number,
  incomingQuantityGrams: number,
  incomingRatePerKgCents: number
): number {
  if (incomingQuantityGrams <= 0) return currentAvgCostPerKgCents;
  if (currentStockGrams <= 0) return incomingRatePerKgCents;

  const currentTotalVal = (currentStockGrams * currentAvgCostPerKgCents) / 1000;
  const incomingTotalVal = (incomingQuantityGrams * incomingRatePerKgCents) / 1000;
  const totalGrams = currentStockGrams + incomingQuantityGrams;

  return Math.round(((currentTotalVal + incomingTotalVal) * 1000) / totalGrams);
}
```

### Financial Metric Distinction
- **Cost of Goods Sold (COGS)**:
  $$\text{COGS} = \sum (\text{Sold Quantity Grams} \times \text{Weighted Average Cost per Gram})$$
- **Gross Profit**:
  $$\text{Gross Profit} = \text{Sales Revenue} - \text{COGS}$$
- **Net Profit**:
  $$\text{Net Profit} = \text{Gross Profit} - \text{Operating Expenses}$$
