import React from 'react';
import { CheckCircle2, Clock, AlertTriangle, WifiOff } from 'lucide-react';

export type BadgeVariant =
  | 'PAID'
  | 'PARTIALLY_PAID'
  | 'UNPAID'
  | 'SYNCED'
  | 'PENDING'
  | 'CONFLICT'
  | 'OFFLINE'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'LOW_STOCK'
  | 'NORMAL';

interface StatusBadgeProps {
  status: string | BadgeVariant;
  label?: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, className = '' }) => {
  const normalized = String(status).toUpperCase();

  switch (normalized) {
    case 'PAID':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200/80 shadow-xs ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
          {label || 'Paid'}
        </span>
      );

    case 'PARTIALLY_PAID':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/80 shadow-xs ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />
          {label || 'Partially Paid'}
        </span>
      );

    case 'UNPAID':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 shadow-xs ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          {label || 'Unpaid'}
        </span>
      );

    case 'SYNCED':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-tight bg-emerald-50 text-[#15803D] border border-[#86EFAC]/70 shadow-xs ${className}`}
        >
          <CheckCircle2 className="w-3 h-3 text-[#15803D]" />
          {label || 'SYNCED'}
        </span>
      );

    case 'PENDING':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-tight bg-amber-50 text-amber-700 border border-amber-200 shadow-xs ${className}`}
        >
          <Clock className="w-3 h-3 text-amber-600" />
          {label || 'PENDING'}
        </span>
      );

    case 'CONFLICT':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-tight bg-rose-50 text-rose-700 border border-rose-200 animate-pulse shadow-xs ${className}`}
        >
          <AlertTriangle className="w-3 h-3 text-rose-600" />
          {label || 'CONFLICT'}
        </span>
      );

    case 'OFFLINE':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-tight bg-slate-100 text-slate-600 border border-slate-200 shadow-xs ${className}`}
        >
          <WifiOff className="w-3 h-3 text-slate-500" />
          {label || 'OFFLINE'}
        </span>
      );

    case 'LOW_STOCK':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shadow-xs ${className}`}
        >
          <AlertTriangle className="w-3 h-3 text-amber-600" />
          {label || 'Low Stock'}
        </span>
      );

    case 'NORMAL':
    case 'ACTIVE':
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200 shadow-xs ${className}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
          {label || 'Active'}
        </span>
      );

    default:
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 shadow-xs ${className}`}
        >
          {label || status}
        </span>
      );
  }
};
