/**
 * calculations.test.ts
 *
 * Unit tests for financial precision, unit conversions, purchase/sale totals,
 * and weighted average cost calculations.
 */

import { describe, it, expect } from 'vitest';
import {
  decimalToCents,
  centsToDecimal,
  centsToDecimalString,
  formatCurrency,
  kgToGrams,
  gramsToKg,
  formatKg,
  calculateLineTotalCents,
  PaymentStatus,
} from '@inventory/shared';
import {
  calculatePurchaseTotals,
  calculateSaleTotals,
  calculateWeightedAverageCost,
  calculateGrossProfit,
  calculateNetProfit,
} from '@inventory/business-rules';

// ---------------------------------------------------------------------------
// Currency minor-unit helpers
// ---------------------------------------------------------------------------
describe('decimalToCents', () => {
  it('converts a whole number correctly', () => {
    expect(decimalToCents(100)).toBe(10000);
  });

  it('converts a decimal with two fractional digits', () => {
    expect(decimalToCents(99.99)).toBe(9999);
  });

  it('rounds floating-point imprecision (0.1 + 0.2 = 0.30)', () => {
    // JS: 0.1 + 0.2 = 0.30000000000000004 — must round to 30
    expect(decimalToCents(0.1 + 0.2)).toBe(30);
  });

  it('converts a string with commas', () => {
    expect(decimalToCents('1,250.75')).toBe(125075);
  });

  it('converts zero', () => {
    expect(decimalToCents(0)).toBe(0);
  });

  it('converts negative values', () => {
    expect(decimalToCents(-50.5)).toBe(-5050);
  });
});

describe('centsToDecimal', () => {
  it('converts cents back to decimal', () => {
    expect(centsToDecimal(9999)).toBe(99.99);
  });

  it('handles zero', () => {
    expect(centsToDecimal(0)).toBe(0);
  });
});

describe('centsToDecimalString', () => {
  it('formats cents as a string with 2 decimal places', () => {
    expect(centsToDecimalString(10000)).toBe('100.00');
    expect(centsToDecimalString(50)).toBe('0.50');
  });
});

describe('formatCurrency', () => {
  it('formats a positive amount with default currency symbol', () => {
    const result = formatCurrency(125000);
    expect(result).toContain('1,250.00');
    expect(result).toContain('Rs.');
  });

  it('formats zero', () => {
    expect(formatCurrency(0)).toContain('0.00');
  });

  it('formats a negative amount with a leading minus sign', () => {
    const result = formatCurrency(-5000);
    expect(result).toContain('-');
    expect(result).toContain('50.00');
  });
});

// ---------------------------------------------------------------------------
// Weight unit helpers
// ---------------------------------------------------------------------------
describe('kgToGrams', () => {
  it('converts 1 KG to 1000 grams', () => {
    expect(kgToGrams(1)).toBe(1000);
  });

  it('converts 2.5 KG to 2500 grams', () => {
    expect(kgToGrams(2.5)).toBe(2500);
  });

  it('converts a string "0.750"', () => {
    expect(kgToGrams('0.750')).toBe(750);
  });

  it('converts a string with comma "1,250.500"', () => {
    expect(kgToGrams('1,250.500')).toBe(1250500);
  });

  it('rounds sub-gram floating-point to nearest gram', () => {
    // 1.001 KG should round to 1001 g
    expect(kgToGrams(1.001)).toBe(1001);
  });

  it('returns 0 for invalid string', () => {
    expect(kgToGrams('abc')).toBe(0);
  });
});

describe('gramsToKg', () => {
  it('converts 1000 grams to 1.000 KG', () => {
    expect(gramsToKg(1000)).toBe(1.0);
  });

  it('converts 2750 grams to 2.750 KG', () => {
    expect(gramsToKg(2750)).toBe(2.75);
  });

  it('handles zero', () => {
    expect(gramsToKg(0)).toBe(0);
  });
});

describe('formatKg', () => {
  it('formats 1000 grams as "1.000 KG"', () => {
    expect(formatKg(1000)).toBe('1.000 KG');
  });

  it('formats 500 grams as "0.500 KG"', () => {
    expect(formatKg(500)).toBe('0.500 KG');
  });
});

// ---------------------------------------------------------------------------
// Line total calculation (core business formula)
// ---------------------------------------------------------------------------
describe('calculateLineTotalCents', () => {
  it('computes 1 KG × Rs.100/KG = Rs.100 (10000 cents)', () => {
    // 1000 grams × 10000 cents-per-KG / 1000 = 10000 cents
    expect(calculateLineTotalCents(1000, 10000)).toBe(10000);
  });

  it('computes 2.5 KG × Rs.200/KG = Rs.500', () => {
    // 2500 grams × 20000 cents-per-KG / 1000 = 50000 cents = Rs.500
    expect(calculateLineTotalCents(2500, 20000)).toBe(50000);
  });

  it('computes 0.750 KG × Rs.150/KG = Rs.112.50', () => {
    // 750 grams × 15000 cents-per-KG / 1000 = 11250 cents = Rs.112.50
    expect(calculateLineTotalCents(750, 15000)).toBe(11250);
  });

  it('rounds the result when there is a sub-cent remainder', () => {
    // 333 grams × 10000 cents-per-KG / 1000 = 3330 cents exactly (no rounding needed)
    // 1 gram × 3 cents-per-KG / 1000 = 0.003 → rounds to 0
    expect(calculateLineTotalCents(1, 3)).toBe(0);
    // 334 grams × 3 cents-per-KG / 1000 = 1.002 → rounds to 1
    expect(calculateLineTotalCents(334, 3)).toBe(1);
  });

  it('returns 0 for zero quantity', () => {
    expect(calculateLineTotalCents(0, 15000)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Purchase total calculations
// ---------------------------------------------------------------------------
describe('calculatePurchaseTotals', () => {
  it('calculates a single-item purchase with no payment → UNPAID', () => {
    const result = calculatePurchaseTotals([{ quantityGrams: 1000, ratePerKgCents: 10000 }], 0);
    expect(result.totalAmountCents).toBe(10000);
    expect(result.paidAmountCents).toBe(0);
    expect(result.remainingAmountCents).toBe(10000);
    expect(result.paymentStatus).toBe(PaymentStatus.UNPAID);
  });

  it('calculates a multi-item purchase total correctly', () => {
    const result = calculatePurchaseTotals([
      { quantityGrams: 2000, ratePerKgCents: 15000 }, // 2 KG × Rs.150 = Rs.300
      { quantityGrams: 500, ratePerKgCents: 20000 },  // 0.5 KG × Rs.200 = Rs.100
    ]);
    expect(result.totalAmountCents).toBe(40000); // Rs.400
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].lineTotalCents).toBe(30000);
    expect(result.lines[1].lineTotalCents).toBe(10000);
  });

  it('marks status PARTIALLY_PAID when partial payment is provided', () => {
    const result = calculatePurchaseTotals(
      [{ quantityGrams: 2000, ratePerKgCents: 15000 }],
      15000 // Rs.150 paid on Rs.300 total
    );
    expect(result.paymentStatus).toBe(PaymentStatus.PARTIALLY_PAID);
    expect(result.remainingAmountCents).toBe(15000);
  });

  it('marks status PAID when full amount is provided', () => {
    const result = calculatePurchaseTotals(
      [{ quantityGrams: 1000, ratePerKgCents: 10000 }],
      10000
    );
    expect(result.paymentStatus).toBe(PaymentStatus.PAID);
    expect(result.remainingAmountCents).toBe(0);
  });

  it('never returns a negative remaining amount (overpayment clamps to 0)', () => {
    const result = calculatePurchaseTotals(
      [{ quantityGrams: 1000, ratePerKgCents: 10000 }],
      15000 // overpay
    );
    expect(result.remainingAmountCents).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Sale total calculations
// ---------------------------------------------------------------------------
describe('calculateSaleTotals', () => {
  it('calculates sale with single item and no expenses → UNPAID', () => {
    const result = calculateSaleTotals([{ quantityGrams: 1000, ratePerKgCents: 12000 }]);
    expect(result.subtotalCents).toBe(12000);
    expect(result.totalExpenseCents).toBe(0);
    expect(result.totalAmountCents).toBe(12000);
    expect(result.paymentStatus).toBe(PaymentStatus.UNPAID);
  });

  it('adds sale-specific expenses to the total', () => {
    const result = calculateSaleTotals(
      [{ quantityGrams: 2000, ratePerKgCents: 15000 }],
      [{ amountCents: 2000 }, { amountCents: 1500 }] // transport + loading
    );
    expect(result.subtotalCents).toBe(30000);     // 2 KG × Rs.300
    expect(result.totalExpenseCents).toBe(3500);  // Rs.35
    expect(result.totalAmountCents).toBe(33500);  // Rs.335
  });

  it('marks PARTIALLY_PAID correctly', () => {
    const result = calculateSaleTotals(
      [{ quantityGrams: 1000, ratePerKgCents: 10000 }],
      [],
      5000 // Rs.50 received on Rs.100 total
    );
    expect(result.paymentStatus).toBe(PaymentStatus.PARTIALLY_PAID);
    expect(result.remainingAmountCents).toBe(5000);
  });

  it('marks PAID when full amount received', () => {
    const result = calculateSaleTotals(
      [{ quantityGrams: 1000, ratePerKgCents: 10000 }],
      [],
      10000
    );
    expect(result.paymentStatus).toBe(PaymentStatus.PAID);
    expect(result.remainingAmountCents).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Weighted Average Cost
// ---------------------------------------------------------------------------
describe('calculateWeightedAverageCost', () => {
  it('returns incoming rate when stock is zero (first purchase)', () => {
    expect(calculateWeightedAverageCost(0, 0, 1000, 10000)).toBe(10000);
  });

  it('returns current avg cost when no incoming stock', () => {
    expect(calculateWeightedAverageCost(5000, 10000, 0, 15000)).toBe(10000);
  });

  it('calculates WAC for equal quantities at different rates', () => {
    // 10 KG @ Rs.100/KG + 10 KG @ Rs.200/KG → average Rs.150/KG
    // currentStock = 10000g, avgCost = 10000 cents/KG
    // incoming = 10000g, rate = 20000 cents/KG
    const wac = calculateWeightedAverageCost(10000, 10000, 10000, 20000);
    expect(wac).toBe(15000); // Rs.150/KG in cents
  });

  it('calculates WAC for unequal quantities', () => {
    // 2 KG @ Rs.100/KG + 8 KG @ Rs.200/KG
    // Value: Rs.200 + Rs.1600 = Rs.1800 / 10 KG = Rs.180/KG
    const wac = calculateWeightedAverageCost(2000, 10000, 8000, 20000);
    expect(wac).toBe(18000); // Rs.180/KG in cents
  });

  it('rounds the WAC to nearest cent', () => {
    // 1 KG @ Rs.100 + 2 KG @ Rs.101
    // (100 + 202) / 3 = 302/3 = 100.666... → rounds to 100.67 or 10067 cents
    const wac = calculateWeightedAverageCost(1000, 10000, 2000, 10100);
    // (1*10000 + 2*10100) / 3 = (10000 + 20200) / 3 = 30200 / 3 = 10066.67 → 10067
    expect(wac).toBe(10067);
  });
});

// ---------------------------------------------------------------------------
// Profit calculations
// ---------------------------------------------------------------------------
describe('calculateGrossProfit', () => {
  it('computes revenue minus COGS', () => {
    // Revenue Rs.500, COGS Rs.350 → Gross Profit Rs.150
    expect(calculateGrossProfit(50000, 35000)).toBe(15000);
  });

  it('returns negative gross profit when COGS exceeds revenue', () => {
    expect(calculateGrossProfit(10000, 15000)).toBe(-5000);
  });
});

describe('calculateNetProfit', () => {
  it('deducts operating expenses from gross profit', () => {
    // Gross Profit Rs.150, Expenses Rs.50 → Net Profit Rs.100
    expect(calculateNetProfit(15000, 5000)).toBe(10000);
  });

  it('returns a loss when expenses exceed gross profit', () => {
    expect(calculateNetProfit(5000, 10000)).toBe(-5000);
  });
});
