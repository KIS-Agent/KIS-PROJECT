import {
  calculateLineTotalCents,
  PaymentStatus,
} from '@inventory/shared';

export interface CalculatedLine {
  quantityGrams: number;
  ratePerKgCents: number;
  lineTotalCents: number;
}

export function calculatePurchaseTotals(
  items: Array<{ quantityGrams: number; ratePerKgCents: number }>,
  paidAmountCents = 0
): {
  lines: CalculatedLine[];
  totalAmountCents: number;
  paidAmountCents: number;
  remainingAmountCents: number;
  paymentStatus: PaymentStatus;
} {
  const lines: CalculatedLine[] = items.map((item) => ({
    quantityGrams: item.quantityGrams,
    ratePerKgCents: item.ratePerKgCents,
    lineTotalCents: calculateLineTotalCents(item.quantityGrams, item.ratePerKgCents),
  }));

  const totalAmountCents = lines.reduce((acc, line) => acc + line.lineTotalCents, 0);
  const remainingAmountCents = Math.max(0, totalAmountCents - paidAmountCents);

  let paymentStatus = PaymentStatus.UNPAID;
  if (paidAmountCents >= totalAmountCents && totalAmountCents > 0) {
    paymentStatus = PaymentStatus.PAID;
  } else if (paidAmountCents > 0) {
    paymentStatus = PaymentStatus.PARTIALLY_PAID;
  }

  return {
    lines,
    totalAmountCents,
    paidAmountCents,
    remainingAmountCents,
    paymentStatus,
  };
}

export function calculateSaleTotals(
  items: Array<{ quantityGrams: number; ratePerKgCents: number }>,
  expenses: Array<{ amountCents: number }> = [],
  receivedAmountCents = 0
): {
  lines: CalculatedLine[];
  subtotalCents: number;
  totalExpenseCents: number;
  totalAmountCents: number;
  receivedAmountCents: number;
  remainingAmountCents: number;
  paymentStatus: PaymentStatus;
} {
  const lines: CalculatedLine[] = items.map((item) => ({
    quantityGrams: item.quantityGrams,
    ratePerKgCents: item.ratePerKgCents,
    lineTotalCents: calculateLineTotalCents(item.quantityGrams, item.ratePerKgCents),
  }));

  const subtotalCents = lines.reduce((acc, line) => acc + line.lineTotalCents, 0);
  const totalExpenseCents = expenses.reduce((acc, exp) => acc + exp.amountCents, 0);
  const totalAmountCents = subtotalCents + totalExpenseCents;
  const remainingAmountCents = Math.max(0, totalAmountCents - receivedAmountCents);

  let paymentStatus = PaymentStatus.UNPAID;
  if (receivedAmountCents >= totalAmountCents && totalAmountCents > 0) {
    paymentStatus = PaymentStatus.PAID;
  } else if (receivedAmountCents > 0) {
    paymentStatus = PaymentStatus.PARTIALLY_PAID;
  }

  return {
    lines,
    subtotalCents,
    totalExpenseCents,
    totalAmountCents,
    receivedAmountCents,
    remainingAmountCents,
    paymentStatus,
  };
}

/**
 * Calculates new Weighted Average Acquisition Cost per KG (in cents)
 * when a new purchase batch arrives.
 */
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

  const newAvgCost = Math.round(((currentTotalVal + incomingTotalVal) * 1000) / totalGrams);
  return newAvgCost;
}

export function calculateGrossProfit(revenueCents: number, cogsCents: number): number {
  return revenueCents - cogsCents;
}

export function calculateNetProfit(
  grossProfitCents: number,
  operatingExpensesCents: number
): number {
  return grossProfitCents - operatingExpensesCents;
}
