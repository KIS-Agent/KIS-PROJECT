import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  TrendingUp,
  ShoppingCart,
  Users,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft,
  Boxes,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import { formatCurrency, Purchase, Sale } from '@inventory/shared';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';

export const Dashboard: React.FC = () => {
  const [financial, setFinancial] = useState<any>(null);
  const [recentPurchases, setRecentPurchases] = useState<Purchase[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      if (!window.electronAPI) return;
      try {
        const today = new Date().toISOString().slice(0, 10);
        const [fin, purchs, sls, stockSummaries] = await Promise.all([
          window.electronAPI.getFinancialSummary(today, today),
          window.electronAPI.listPurchases(),
          window.electronAPI.listSales(),
          window.electronAPI.listAllStockSummaries(),
        ]);

        setFinancial(fin);
        setRecentPurchases(purchs.slice(0, 5));
        setRecentSales(sls.slice(0, 5));
        setLowStockCount(stockSummaries.filter((s: any) => s.isLowStock).length);
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const purchaseColumns: ColumnDef<Purchase>[] = [
    {
      id: 'voucher',
      header: 'Voucher',
      cell: (p) => (
        <span className="font-mono font-bold text-slate-900 whitespace-nowrap">
          {p.docNumber}
        </span>
      ),
      minWidth: '120px',
    },
    {
      id: 'date',
      header: 'Date',
      cell: (p) => (
        <span className="font-mono text-slate-500 whitespace-nowrap">
          {p.purchaseDate}
        </span>
      ),
      minWidth: '95px',
    },
    {
      id: 'vendor',
      header: 'Vendor / Supplier',
      cell: (p) => (
        <span className="font-semibold text-slate-800">
          {p.vendorName || 'Vendor'}
        </span>
      ),
      minWidth: '130px',
    },
    {
      id: 'amount',
      header: 'Total (Rs.)',
      cell: (p) => (
        <span className="font-bold text-slate-900">
          {formatCurrency(p.totalAmountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '110px',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (p) => <StatusBadge status={p.paymentStatus} />,
      align: 'center',
      minWidth: '90px',
    },
  ];

  const saleColumns: ColumnDef<Sale>[] = [
    {
      id: 'invoice',
      header: 'Invoice',
      cell: (s) => (
        <span className="font-mono font-bold text-slate-900 whitespace-nowrap">
          {s.docNumber}
        </span>
      ),
      minWidth: '120px',
    },
    {
      id: 'date',
      header: 'Date',
      cell: (s) => (
        <span className="font-mono text-slate-500 whitespace-nowrap">
          {s.saleDate}
        </span>
      ),
      minWidth: '95px',
    },
    {
      id: 'customer',
      header: 'Customer (گاہک)',
      cell: (s) => (
        <span className="font-semibold text-slate-800">
          {s.customerName || 'Customer'}
        </span>
      ),
      minWidth: '130px',
    },
    {
      id: 'amount',
      header: 'Grand Total (Rs.)',
      cell: (s) => (
        <span className="font-bold text-[#15803D]">
          {formatCurrency(s.totalAmountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '115px',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (s) => <StatusBadge status={s.paymentStatus} />,
      align: 'center',
      minWidth: '90px',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3.5 bg-white border border-slate-200/90 p-4 sm:p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Business Overview
            </h1>
            <span dir="rtl" className="font-urdu text-sm sm:text-base font-bold text-[#15803D]">
              (کاروباری رپورٹ و خلاصہ)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time trade position, receivables, payables, and local operational metrics
          </p>
        </div>

        {/* Both dashboard shortcuts navigate directly to create forms */}
        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <Link
            to="/purchases?action=new"
            className="flex items-center gap-2 px-3.5 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Purchase</span>
          </Link>
          <Link
            to="/sales?action=new"
            className="flex items-center gap-2 px-3.5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-slate-950 font-bold rounded-xl text-xs shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4 text-slate-950" />
            <span>New Sale</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Cash In Hand - Soft Peach Warm Tint */}
        <div className="bg-[#FFF8F5] border border-[#FED7AA]/70 p-4 sm:p-4.5 rounded-2xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Cash in Hand</span>
            <div className="w-8 h-8 rounded-lg bg-[#FFEDD5] border border-[#FDBA74]/50 flex items-center justify-center text-[#C53030]">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-[#C53030] tracking-tight font-mono">
            {financial ? formatCurrency(financial.closingCashCents) : '...'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Reconciled with Cashbook</div>
        </div>

        {/* Today's Sales - Soft Mint Green Tint */}
        <div className="bg-[#F2FBF4] border border-[#BBF7D0]/80 p-4 sm:p-4.5 rounded-2xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Today's Sales</span>
            <div className="w-8 h-8 rounded-lg bg-[#DCFCE7] border border-[#86EFAC]/60 flex items-center justify-center text-[#15803D]">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono">
            {financial ? formatCurrency(financial.totalSalesCents) : '...'}
          </div>
          <div className="mt-1 text-[11px] text-[#15803D] flex items-center gap-1 font-semibold">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Gross: {financial ? formatCurrency(financial.grossProfitCents) : '...'}</span>
          </div>
        </div>

        {/* Total Receivables - Clean Card */}
        <div className="bg-white border border-slate-200/90 p-4 sm:p-4.5 rounded-2xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Customer Receivables</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono">
            {financial ? formatCurrency(financial.totalReceivablesCents) : '...'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Uncollected customer balances</div>
        </div>

        {/* Total Payables - Soft Pastel Yellow Tint */}
        <div className="bg-[#FEFCE8] border border-[#FEF08A]/80 p-4 sm:p-4.5 rounded-2xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Supplier Payables</span>
            <div className="w-8 h-8 rounded-lg bg-[#FEF08A] border border-[#FDE047]/60 flex items-center justify-center text-[#B45309]">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono">
            {financial ? formatCurrency(financial.totalPayablesCents) : '...'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Outstanding liabilities</div>
        </div>
      </div>

      {/* Stock Valuation & Low Stock Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Total Inventory Valuation - Warm Maize Yellow Banner */}
        <div className="md:col-span-2 bg-[#FEF9E7] border border-[#FDE68A]/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between shadow-xs">
          <div>
            <div className="text-xs font-semibold text-slate-700">Total Inventory Valuation</div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 font-mono">
              {financial ? formatCurrency(financial.totalStockValuationCents) : '...'}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">Weighted average acquisition cost basis across all commodities</p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-[#FDE047]/60 border border-[#FACC15]/60 flex items-center justify-center text-[#B45309] shadow-xs shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
        </div>

        {/* Low Stock Warnings - Calm neutral if 0, Amber if > 0 */}
        <div
          className={`p-4 sm:p-5 rounded-2xl flex items-center justify-between shadow-xs border ${
            lowStockCount > 0
              ? 'bg-[#FFFBEB] border-[#FDE68A]/80 text-[#D97706]'
              : 'bg-white border-slate-200/90 text-slate-800'
          }`}
        >
          <div>
            <div className="text-xs font-semibold text-slate-700">Low Stock Warnings</div>
            <div
              className={`text-xl sm:text-2xl font-bold mt-1 font-mono ${
                lowStockCount > 0 ? 'text-[#D97706]' : 'text-[#15803D]'
              }`}
            >
              {lowStockCount} Items
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {lowStockCount > 0 ? 'Items below reorder threshold' : 'All stock levels healthy'}
            </p>
          </div>
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs shrink-0 border ${
              lowStockCount > 0
                ? 'bg-[#FED7AA] border-[#FDBA74]/60 text-[#C2410C]'
                : 'bg-emerald-50 border-emerald-200 text-[#15803D]'
            }`}
          >
            {lowStockCount > 0 ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>
        </div>
      </div>

      {/* Recent Purchases and Recent Sales Tables using Shared DataTable */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Recent Purchases */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-slate-900">Recent Purchases (تازہ خریداری)</h2>
            <Link
              to="/purchases"
              className="text-xs text-[#15803D] hover:text-[#166534] hover:underline font-semibold"
            >
              View All →
            </Link>
          </div>
          <DataTable
            data={recentPurchases}
            columns={purchaseColumns}
            getRowId={(p) => p.id}
            loading={loading}
            emptyMessage="No purchases recorded yet"
            emptySubMessage="Click 'New Purchase' above to record inbound commodities"
          />
        </div>

        {/* Recent Sales */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-slate-900">Recent Sales (تازہ فروخت)</h2>
            <Link
              to="/sales"
              className="text-xs text-[#15803D] hover:text-[#166534] hover:underline font-semibold"
            >
              View All →
            </Link>
          </div>
          <DataTable
            data={recentSales}
            columns={saleColumns}
            getRowId={(s) => s.id}
            loading={loading}
            emptyMessage="No sales recorded yet"
            emptySubMessage="Click 'New Sale' above to create customer invoice vouchers"
          />
        </div>
      </div>
    </div>
  );
};
