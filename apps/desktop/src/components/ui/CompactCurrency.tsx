import React from 'react';
import { formatCurrency } from '@inventory/shared';

export function formatCompactCurrency(cents: number, prefix?: '+' | '-', currency = 'Rs.'): string {
  const isNegative = cents < 0;
  const amount = Math.abs(cents) / 100;
  const sign = prefix ?? (isNegative ? '-' : '');

  const trimDecimals = (val: string) => val.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');

  let short: string;
  if (amount >= 1_000_000_000) {
    short = `${trimDecimals((amount / 1_000_000_000).toFixed(2))}B`;
  } else if (amount >= 1_000_000) {
    short = `${trimDecimals((amount / 1_000_000).toFixed(2))}mil`;
  } else if (amount >= 1_000) {
    short = `${(amount / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  } else {
    short = amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  return `${sign}${currency} ${short}`;
}

interface CompactCurrencyProps {
  cents: number;
  prefix?: '+' | '-';
  className?: string;
}

export const CompactCurrency: React.FC<CompactCurrencyProps> = ({ cents, prefix, className = '' }) => {
  const compactText = formatCompactCurrency(cents, prefix);
  const fullText = prefix ? `${prefix}${formatCurrency(Math.abs(cents))}` : formatCurrency(cents);

  return (
    <span className="group relative inline-block cursor-default">
      <span className={className}>{compactText}</span>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-0 bottom-full mb-1.5 z-30 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white shadow-lg opacity-0 transition-opacity duration-150 group-hover:opacity-100"
      >
        {fullText}
      </span>
    </span>
  );
};
