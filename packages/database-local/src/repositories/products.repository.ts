import { Client } from '@libsql/client';
import {
  generateUUID,
  Product,
  ProductInput,
  ProductStockSummary,
  OperationType,
} from '@inventory/shared';
import { computeStockBalance } from '@inventory/business-rules';

export class ProductsRepository {
  constructor(private client: Client) {}

  async createProduct(input: ProductInput, deviceCode: string): Promise<Product> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const batch: Array<{ sql: string; args: any[] }> = [
      {
        sql: `
          INSERT INTO products (
            id, code, name, sku, unit, opening_quantity_grams,
            opening_value_cents, reorder_threshold_grams, active,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          id,
          input.code,
          input.name,
          input.sku || null,
          input.unit || 'KG',
          input.openingQuantityGrams || 0,
          input.openingValueCents || 0,
          input.reorderThresholdGrams || null,
          input.active ? 1 : 0,
          now,
          now,
        ],
      },
    ];

    if (input.openingQuantityGrams > 0) {
      const unitCost = input.openingQuantityGrams > 0
        ? Math.round((input.openingValueCents * 1000) / input.openingQuantityGrams)
        : 0;

      batch.push({
        sql: `
          INSERT INTO stock_movements (
            id, product_id, movement_type, quantity_grams, unit_cost_cents,
            reference_doc_type, reference_doc_id, reference_doc_no, notes, created_at
          ) VALUES (?, ?, 'OPENING', ?, ?, 'OPENING', ?, 'OPENING', 'Opening Stock', ?)
        `,
        args: [generateUUID(), id, input.openingQuantityGrams, unitCost, id, now],
      });
    }

    batch.push({
      sql: `
        INSERT INTO sync_outbox (
          id, operation_id, device_id, operation_type, entity_type,
          entity_id, payload, attempts, status, created_at
        ) VALUES (?, ?, ?, ?, 'product', ?, ?, 0, 'PENDING', ?)
      `,
      args: [
        generateUUID(),
        generateUUID(),
        deviceCode,
        OperationType.UPSERT_PRODUCT,
        id,
        JSON.stringify({ productId: id, ...input }),
        now,
      ],
    });

    await this.client.batch(batch, 'write');
    return (await this.getProductById(id))!;
  }

  async updateProduct(id: string, input: Partial<ProductInput>, deviceCode: string): Promise<Product | null> {
    const existing = await this.getProductById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const updated = { ...existing, ...input };

    await this.client.batch(
      [
        {
          sql: `
            UPDATE products SET
              code = ?, name = ?, sku = ?, unit = ?,
              opening_quantity_grams = ?, opening_value_cents = ?,
              reorder_threshold_grams = ?, active = ?, updated_at = ?
            WHERE id = ?
          `,
          args: [
            updated.code,
            updated.name,
            updated.sku || null,
            updated.unit,
            updated.openingQuantityGrams,
            updated.openingValueCents,
            updated.reorderThresholdGrams || null,
            updated.active ? 1 : 0,
            now,
            id,
          ],
        },
        {
          sql: `
            INSERT INTO sync_outbox (
              id, operation_id, device_id, operation_type, entity_type,
              entity_id, payload, attempts, status, created_at
            ) VALUES (?, ?, ?, ?, 'product', ?, ?, 0, 'PENDING', ?)
          `,
          args: [
            generateUUID(),
            generateUUID(),
            deviceCode,
            OperationType.UPSERT_PRODUCT,
            id,
            JSON.stringify({ productId: id, ...updated }),
            now,
          ],
        },
      ],
      'write'
    );

    return await this.getProductById(id);
  }

  async getProductById(id: string): Promise<Product | null> {
    const res = await this.client.execute({
      sql: `SELECT * FROM products WHERE id = ?`,
      args: [id],
    });
    const row = res.rows[0];
    if (!row) return null;
    return this.mapRowToProduct(row);
  }

  async listProducts(options?: { activeOnly?: boolean; search?: string }): Promise<Product[]> {
    let sql = `SELECT * FROM products WHERE 1=1`;
    const args: any[] = [];

    if (options?.activeOnly) {
      sql += ` AND active = 1`;
    }
    if (options?.search) {
      sql += ` AND (name LIKE ? OR code LIKE ? OR sku LIKE ?)`;
      const s = `%${options.search}%`;
      args.push(s, s, s);
    }

    sql += ` ORDER BY name ASC`;
    const res = await this.client.execute({ sql, args });
    return res.rows.map(this.mapRowToProduct);
  }

  async getProductStockSummary(productId: string): Promise<ProductStockSummary | null> {
    const product = await this.getProductById(productId);
    if (!product) return null;

    const res = await this.client.execute({
      sql: `
        SELECT
          movement_type,
          SUM(quantity_grams) as total_grams,
          SUM(CASE WHEN quantity_grams > 0 THEN (quantity_grams * unit_cost_cents) / 1000 ELSE 0 END) as total_inbound_value
        FROM stock_movements
        WHERE product_id = ?
        GROUP BY movement_type
      `,
      args: [productId],
    });

    let purchased = 0;
    let sold = 0;
    let returned = 0;
    let adjusted = 0;
    let totalAcquisitionCostCents = product.openingValueCents;
    let totalInboundGrams = product.openingQuantityGrams;

    for (const r of res.rows) {
      const g = Number(r.total_grams ?? 0);
      const mType = String(r.movement_type);
      if (mType === 'PURCHASE') {
        purchased += g;
        totalAcquisitionCostCents += Number(r.total_inbound_value ?? 0);
        totalInboundGrams += g;
      } else if (mType === 'SALE') {
        sold += g;
      } else if (mType === 'PURCHASE_RETURN') {
        purchased += g;
      } else if (mType === 'SALE_RETURN') {
        returned += g;
      } else if (mType === 'ADJUSTMENT') {
        adjusted += g;
      }
    }

    const avgCostPerKgCents = totalInboundGrams > 0
      ? Math.round((totalAcquisitionCostCents * 1000) / totalInboundGrams)
      : 0;

    const computed = computeStockBalance({
      openingGrams: product.openingQuantityGrams,
      purchasedGrams: purchased,
      soldGrams: sold,
      returnedGrams: returned,
      adjustedGrams: adjusted,
      avgCostPerKgCents,
      reorderThresholdGrams: product.reorderThresholdGrams,
    });

    return {
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      unit: product.unit,
      openingQuantityGrams: product.openingQuantityGrams,
      purchasedQuantityGrams: purchased,
      soldQuantityGrams: sold,
      returnedQuantityGrams: returned,
      adjustedQuantityGrams: adjusted,
      currentStockGrams: computed.currentStockGrams,
      averageAcquisitionCostCents: avgCostPerKgCents,
      estimatedValuationCents: computed.estimatedValuationCents,
      reorderThresholdGrams: product.reorderThresholdGrams,
      isLowStock: computed.isLowStock,
    };
  }

  async listAllProductStockSummaries(): Promise<ProductStockSummary[]> {
    const prods = await this.listProducts({ activeOnly: true });
    const summaries: ProductStockSummary[] = [];
    for (const p of prods) {
      const s = await this.getProductStockSummary(p.id);
      if (s) summaries.push(s);
    }
    return summaries;
  }

  private mapRowToProduct(row: any): Product {
    return {
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      sku: row.sku ? String(row.sku) : undefined,
      unit: String(row.unit),
      openingQuantityGrams: Number(row.opening_quantity_grams),
      openingValueCents: Number(row.opening_value_cents),
      reorderThresholdGrams: row.reorder_threshold_grams ? Number(row.reorder_threshold_grams) : undefined,
      active: Boolean(row.active),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }
}
