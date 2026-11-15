/**
 * Inventory Stock Calculation and Valuation Rules
 */

export interface StockCalculationInput {
  openingGrams: number;
  purchasedGrams: number;
  soldGrams: number;
  returnedGrams: number;
  adjustedGrams: number; // can be positive or negative
  avgCostPerKgCents: number;
  reorderThresholdGrams?: number;
}

export function computeStockBalance(input: StockCalculationInput): {
  currentStockGrams: number;
  estimatedValuationCents: number;
  isLowStock: boolean;
} {
  const currentStockGrams =
    input.openingGrams +
    input.purchasedGrams -
    input.soldGrams +
    input.returnedGrams +
    input.adjustedGrams;

  const estimatedValuationCents = Math.round(
    (Math.max(0, currentStockGrams) * input.avgCostPerKgCents) / 1000
  );

  const isLowStock =
    input.reorderThresholdGrams !== undefined &&
    input.reorderThresholdGrams > 0 &&
    currentStockGrams <= input.reorderThresholdGrams;

  return {
    currentStockGrams,
    estimatedValuationCents,
    isLowStock,
  };
}
