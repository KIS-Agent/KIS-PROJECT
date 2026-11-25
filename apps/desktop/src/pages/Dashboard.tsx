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
} from 'lucide-react';
import { formatCurrency, formatKg, Purchase, Sale } from '@inventory/shared';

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

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">Business Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">Real-time trade position and local operational metrics</p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/purchases"
            className="flex items-center gap-2 px-3.5 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Purchase</span>
          </Link>
          <Link
            to="/sales"
            className="flex items-center gap-2 px-3.5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-slate-950 font-bold rounded-xl text-xs shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-slate-950" />
            <span>New Sale</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Cash In Hand - Soft Peach Warm Tint */}
        <div className="bg-[#FFF7F2] border border-[#FED7AA]/60 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Cash in Hand</span>
            <div className="w-8 h-8 rounded-lg bg-[#FFEDD5] border border-[#FDBA74]/50 flex items-center justify-center text-[#C53030]">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-[#C53030] tracking-tight">
            {financial ? formatCurrency(financial.closingCashCents) : '...'}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">Reconciled with Cashbook</div>
        </div>

        {/* Today's Sales - Soft Mint Green Tint */}
        <div className="bg-[#F0FDF4] border border-[#BBF7D0]/70 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Today's Sales</span>
            <div className="w-8 h-8 rounded-lg bg-[#DCFCE7] border border-[#86EFAC]/50 flex items-center justify-center text-[#15803D]">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900 tracking-tight">
            {financial ? formatCurrency(financial.totalSalesCents) : '...'}
          </div>
          <div className="mt-2 text-[11px] text-[#15803D] flex items-center gap-1 font-semibold">
            <ArrowUpRight className="w-3 h-3" />
            <span>Gross: {financial ? formatCurrency(financial.grossProfitCents) : '...'}</span>
          </div>
        </div>

        {/* Total Receivables - Clean Pure White Card */}
        <div className="bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Customer Receivables</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900 tracking-tight">
            {financial ? formatCurrency(financial.totalReceivablesCents) : '...'}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">Uncollected customer balances</div>
        </div>

        {/* Total Payables - Soft Pastel Yellow Tint */}
        <div className="bg-[#FEFCE8] border border-[#FEF08A]/70 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Supplier Payables</span>
            <div className="w-8 h-8 rounded-lg bg-[#FEF08A] border border-[#FDE047]/50 flex items-center justify-center text-[#B45309]">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900 tracking-tight">
            {financial ? formatCurrency(financial.totalPayablesCents) : '...'}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">Outstanding liabilities</div>
        </div>
      </div>

      {/* Stock Valuation & Low Stock Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total Inventory Valuation - Warm Maize Yellow Banner */}
        <div className="md:col-span-2 bg-[#FEF9E7] border border-[#FDE68A]/70 p-5 rounded-2xl flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs font-medium text-slate-600">Total Inventory Valuation</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              {financial ? formatCurrency(financial.totalStockValuationCents) : '...'}
            </div>
            <p className="text-xs text-slate-500 mt-1">Weighted average acquisition cost basis</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#FDE047]/60 border border-[#FACC15]/60 flex items-center justify-center text-[#B45309] shadow-sm">
            <Boxes className="w-6 h-6" />
          </div>
        </div>

        {/* Low Stock Warnings - Soft Amber Tint */}
        <div className="bg-[#FFFBEB] border border-[#FDE68A]/70 p-5 rounded-2xl flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs font-medium text-slate-600">Low Stock Warnings</div>
            <div className="text-2xl font-bold text-[#D97706] mt-1">{lowStockCount} Items</div>
            <p className="text-xs text-slate-500 mt-1">Below reorder threshold</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#FED7AA] border border-[#FDBA74]/60 flex items-center justify-center text-[#C2410C] shadow-sm">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Recent Purchases and Sales Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Purchases */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-slate-900">Recent Purchases</h2>
            <Link to="/purchases" className="text-xs text-[#15803D] hover:underline font-semibold">
              View All
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                  <th className="py-2.5 px-2">Voucher</th>
                  <th className="py-2.5 px-2">Vendor</th>
                  <th className="py-2.5 px-2 text-right">Amount</th>
                  <th className="py-2.5 px-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPurchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-2 font-mono text-slate-800 font-medium">{p.docNumber}</td>
                    <td className="py-2.5 px-2 text-slate-900 font-medium">{p.vendorName || 'Vendor'}</td>
                    <td className="py-2.5 px-2 text-right font-semibold text-slate-900">
                      {formatCurrency(p.totalAmountCents)}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                        {p.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
                {recentPurchases.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      No purchases recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Sales */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-slate-900">Recent Sales</h2>
            <Link to="/sales" className="text-xs text-[#15803D] hover:underline font-semibold">
              View All
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                  <th className="py-2.5 px-2">Invoice</th>
                  <th className="py-2.5 px-2">Customer</th>
                  <th className="py-2.5 px-2 text-right">Amount</th>
                  <th className="py-2.5 px-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-2 font-mono text-slate-800 font-medium">{s.docNumber}</td>
                    <td className="py-2.5 px-2 text-slate-900 font-medium">{s.customerName || 'Customer'}</td>
                    <td className="py-2.5 px-2 text-right font-bold text-[#15803D]">
                      {formatCurrency(s.totalAmountCents)}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                        {s.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
                {recentSales.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      No sales recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
