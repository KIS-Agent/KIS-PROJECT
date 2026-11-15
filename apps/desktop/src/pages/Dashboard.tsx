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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide">Business Overview</h1>
          <p className="text-xs text-slate-400 mt-0.5">Real-time trade position and local operational metrics</p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/purchases"
            className="flex items-center gap-2 px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-sky-950 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Purchase</span>
          </Link>
          <Link
            to="/sales"
            className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-950 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Sale</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Cash In Hand */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Cash in Hand</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-950/80 border border-emerald-800/60 flex items-center justify-center text-emerald-400">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-white tracking-tight">
            {financial ? formatCurrency(financial.closingCashCents) : '...'}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">Reconciled with Cashbook</div>
        </div>

        {/* Today's Sales */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Today's Sales</span>
            <div className="w-8 h-8 rounded-lg bg-sky-950/80 border border-sky-800/60 flex items-center justify-center text-sky-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-white tracking-tight">
            {financial ? formatCurrency(financial.totalSalesCents) : '...'}
          </div>
          <div className="mt-2 text-[11px] text-emerald-400 flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3" />
            <span>Gross: {financial ? formatCurrency(financial.grossProfitCents) : '...'}</span>
          </div>
        </div>

        {/* Total Receivables */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Customer Receivables</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-950/80 border border-indigo-800/60 flex items-center justify-center text-indigo-400">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-indigo-400 tracking-tight">
            {financial ? formatCurrency(financial.totalReceivablesCents) : '...'}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">Uncollected customer balances</div>
        </div>

        {/* Total Payables */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Supplier Payables</span>
            <div className="w-8 h-8 rounded-lg bg-rose-950/80 border border-rose-800/60 flex items-center justify-center text-rose-400">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-rose-400 tracking-tight">
            {financial ? formatCurrency(financial.totalPayablesCents) : '...'}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">Outstanding liabilities</div>
        </div>
      </div>

      {/* Stock Valuation & Low Stock Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 bg-slate-900 border border-slate-800 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-400">Total Inventory Valuation</div>
            <div className="text-2xl font-bold text-white mt-1">
              {financial ? formatCurrency(financial.totalStockValuationCents) : '...'}
            </div>
            <p className="text-xs text-slate-500 mt-1">Weighted average acquisition cost basis</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-slate-800 flex items-center justify-center text-sky-400">
            <Boxes className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-400">Low Stock Warnings</div>
            <div className="text-2xl font-bold text-amber-400 mt-1">{lowStockCount} Items</div>
            <p className="text-xs text-slate-500 mt-1">Below reorder threshold</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-950/60 border border-amber-800/60 flex items-center justify-center text-amber-400">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Recent Purchases and Sales Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Purchases */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white">Recent Purchases</h2>
            <Link to="/purchases" className="text-xs text-sky-400 hover:underline">
              View All
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-2.5 font-medium">Voucher</th>
                  <th className="pb-2.5 font-medium">Vendor</th>
                  <th className="pb-2.5 font-medium text-right">Amount</th>
                  <th className="pb-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {recentPurchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 font-mono text-slate-300">{p.docNumber}</td>
                    <td className="py-2.5 text-slate-200">{p.vendorName || 'Vendor'}</td>
                    <td className="py-2.5 text-right font-medium text-slate-100">
                      {formatCurrency(p.totalAmountCents)}
                    </td>
                    <td className="py-2.5 text-right">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                        {p.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
                {recentPurchases.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No purchases recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Sales */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white">Recent Sales</h2>
            <Link to="/sales" className="text-xs text-sky-400 hover:underline">
              View All
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-2.5 font-medium">Invoice</th>
                  <th className="pb-2.5 font-medium">Customer</th>
                  <th className="pb-2.5 font-medium text-right">Amount</th>
                  <th className="pb-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {recentSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 font-mono text-slate-300">{s.docNumber}</td>
                    <td className="py-2.5 text-slate-200">{s.customerName || 'Customer'}</td>
                    <td className="py-2.5 text-right font-medium text-emerald-400">
                      {formatCurrency(s.totalAmountCents)}
                    </td>
                    <td className="py-2.5 text-right">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                        {s.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
                {recentSales.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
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
