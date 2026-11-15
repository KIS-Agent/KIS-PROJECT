/**
 * Financial and Quantity Precision Helpers
 *
 * Money is stored in integer minor units (e.g. Paisa / Cents, where 100 = 1.00 unit).
 * Product weight is stored in integer grams (1 KG = 1000 grams).
 */

export function decimalToCents(val: number | string): number {
  if (typeof val === 'number') {
    return Math.round(val * 100);
  }
  const clean = val.replace(/,/g, '').trim();
  const num = parseFloat(clean);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

export function centsToDecimal(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function centsToDecimalString(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function formatCurrency(cents: number, currency = 'Rs.'): string {
  const isNegative = cents < 0;
  const abs = Math.abs(cents);
  const formatted = (abs / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? '-' : ''}${currency} ${formatted}`;
}

export function kgToGrams(kg: number | string): number {
  if (typeof kg === 'number') {
    return Math.round(kg * 1000);
  }
  const clean = kg.replace(/,/g, '').trim();
  const num = parseFloat(clean);
  if (isNaN(num)) return 0;
  return Math.round(num * 1000);
}

export function gramsToKg(grams: number): number {
  return Number((grams / 1000).toFixed(3));
}

export function formatKg(grams: number): string {
  const kg = grams / 1000;
  return `${kg.toFixed(3)} KG`;
}

/**
 * Calculates line total in cents.
 * Line Total = (Quantity in KG) * (Rate per KG)
 * = (quantityGrams / 1000) * ratePerKgCents
 * = Math.round((quantityGrams * ratePerKgCents) / 1000)
 */
export function calculateLineTotalCents(quantityGrams: number, ratePerKgCents: number): number {
  return Math.round((quantityGrams * ratePerKgCents) / 1000);
}
