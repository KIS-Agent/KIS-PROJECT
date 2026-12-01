import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  TrendingUp,
  Users,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
} from 'lucide-react';
import { formatCurrency, Purchase, Sale } from '@inventory/shared';
import { motion } from 'framer-motion';
import { PeakChart } from '../components/ui/peak-chart';

type PeriodKey = 'Weekly' | 'Monthly' | 'Yearly';

function buildSeriesFromRecords<T>(
  records: T[],
  getDate: (r: T) => string,
  getCents: (r: T) => number,
  period: PeriodKey
): { data: number[]; labels: string[]; totalK: number; count: number } {
  const now = new Date();

  if (period === 'Weekly') {
    const days: string[] = [];
    const labels: string[] = [];
    const map = new Map<string, number>();

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      days.push(iso);
      labels.push(d.toLocaleDateString('en-US', { weekday: 'short' }));
      map.set(iso, 0);
    }

    let count = 0;
    for (const r of records) {
      const iso = (getDate(r) || '').slice(0, 10);
      if (map.has(iso)) {
        map.set(iso, (map.get(iso) || 0) + getCents(r));
        count++;
      }
    }

    const data = days.map((iso) => Number(((map.get(iso) || 0) / 100000).toFixed(2)));
    const totalCents = days.reduce((acc, iso) => acc + (map.get(iso) || 0), 0);
    return { data, labels, totalK: Number((totalCents / 100000).toFixed(1)), count };
  }

  if (period === 'Yearly') {
    const year = now.getFullYear();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const totals = new Array(12).fill(0);
    let count = 0;

    for (const r of records) {
      const iso = (getDate(r) || '').slice(0, 10);
      const y = Number(iso.slice(0, 4));
      const m = Number(iso.slice(5, 7)) - 1;
      if (y === year && m >= 0 && m < 12) {
        totals[m] += getCents(r);
        count++;
      }
    }

    const data = totals.map((c) => Number((c / 100000).toFixed(2)));
    const totalCents = totals.reduce((a, b) => a + b, 0);
    return { data, labels: months, totalK: Number((totalCents / 100000).toFixed(1)), count };
  }

  // Monthly: last 30 days
  const days: string[] = [];
  const labels: string[] = [];
  const map = new Map<string, number>();

  for (let i = 29; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    days.push(iso);
    labels.push(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    map.set(iso, 0);
  }

  let count = 0;
  for (const r of records) {
    const iso = (getDate(r) || '').slice(0, 10);
    if (map.has(iso)) {
      map.set(iso, (map.get(iso) || 0) + getCents(r));
      count++;
    }
  }

  const data = days.map((iso) => Number(((map.get(iso) || 0) / 100000).toFixed(2)));
  const totalCents = days.reduce((acc, iso) => acc + (map.get(iso) || 0), 0);
  return { data, labels, totalK: Number((totalCents / 100000).toFixed(1)), count };
}

export const Dashboard: React.FC = () => {
  const [financial, setFinancial] = useState<any>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchasePeriod, setPurchasePeriod] = useState<PeriodKey>('Monthly');
  const [salePeriod, setSalePeriod] = useState<PeriodKey>('Monthly');

  const panelRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState<number>(820);

  useEffect(() => {
    async function loadData() {
      if (!window.electronAPI) return;
      try {
        const today = new Date().toISOString().slice(0, 10);
        const [fin, purchs, sls] = await Promise.all([
          window.electronAPI.getFinancialSummary(today, today),
          window.electronAPI.listPurchases(),
          window.electronAPI.listSales(),
        ]);

        setFinancial(fin);
        setPurchases(purchs || []);
        setSales(sls || []);
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      }
    }
    loadData();
  }, []);

  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = el.clientWidth;
      if (w > 0) setChartWidth(w);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const purchaseSeries = useMemo(
    () =>
      buildSeriesFromRecords(
        purchases,
        (p) => p.purchaseDate,
        (p) => p.totalAmountCents,
        purchasePeriod
      ),
    [purchases, purchasePeriod]
  );

  const saleSeries = useMemo(
    () =>
      buildSeriesFromRecords(
        sales,
        (s) => s.saleDate,
        (s) => s.totalAmountCents,
        salePeriod
      ),
    [sales, salePeriod]
  );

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

      {/* KPI Cards Grid - Compact Light-Green & Off-White */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Cash In Hand */}
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          className="bg-[#FDFBF9] border border-emerald-200/80 p-3.5 rounded-xl shadow-xs flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600">Cash in Hand</span>
            <div className="w-7 h-7 rounded-lg bg-[#EBF5E8] border border-emerald-200 flex items-center justify-center text-[#15803D] shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-[#C53030] tracking-tight font-mono whitespace-nowrap">
            {financial ? formatCurrency(financial.closingCashCents) : '...'}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500">Reconciled with Cashbook</div>
        </motion.div>

        {/* Today's Sales */}
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          className="bg-[#F2FBF4] border border-emerald-200/90 p-3.5 rounded-xl shadow-xs flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700">Today's Sales</span>
            <div className="w-7 h-7 rounded-lg bg-[#DCFCE7] border border-emerald-300/70 flex items-center justify-center text-[#15803D] shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-slate-900 tracking-tight font-mono whitespace-nowrap">
            {financial ? formatCurrency(financial.totalSalesCents) : '...'}
          </div>
          <div className="mt-0.5 text-[10px] text-[#15803D] flex items-center gap-1 font-semibold whitespace-nowrap">
            <ArrowUpRight className="w-3 h-3 shrink-0" />
            <span>Gross: {financial ? formatCurrency(financial.grossProfitCents) : '...'}</span>
          </div>
        </motion.div>

        {/* Customer Receivables */}
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          className="bg-[#F9FCF8] border border-emerald-200/80 p-3.5 rounded-xl shadow-xs flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600">Customer Receivables</span>
            <div className="w-7 h-7 rounded-lg bg-[#EBF5E8] border border-emerald-200 flex items-center justify-center text-[#15803D] shrink-0">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-slate-900 tracking-tight font-mono whitespace-nowrap">
            {financial ? formatCurrency(financial.totalReceivablesCents) : '...'}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500">Uncollected customer balances</div>
        </motion.div>

        {/* Supplier Payables */}
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          className="bg-[#F9FCF8] border border-emerald-200/80 p-3.5 rounded-xl shadow-xs flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600">Supplier Payables</span>
            <div className="w-7 h-7 rounded-lg bg-[#FEF3C7] border border-amber-200 flex items-center justify-center text-[#B45309] shrink-0">
              <ArrowDownLeft className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-slate-900 tracking-tight font-mono whitespace-nowrap">
            {financial ? formatCurrency(financial.totalPayablesCents) : '...'}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500">Outstanding liabilities</div>
        </motion.div>
      </div>

      {/* Live Purchases & Sales PeakCharts */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-slate-900">
              Trade Analytics — Purchases & Sales (خریداری و فروخت)
            </h2>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <Link to="/purchases" className="text-sky-700 hover:underline">
              View Purchases →
            </Link>
            <Link to="/sales" className="text-[#15803D] hover:underline">
              View Sales →
            </Link>
          </div>
        </div>

        <div
          ref={panelRef}
          className="w-full flex flex-col gap-4"
        >
          <PeakChart
            layout="horizontal"
            glow={false}
            width={chartWidth}
            height={176}
            accent="#2ec99a"
            data={saleSeries.data}
            labels={saleSeries.labels}
            value={saleSeries.totalK}
            valueSuffix="k"
            decimals={1}
            title="Sales Collections"
            caption={`${saleSeries.count} invoices • Customer receipts (فروخت)`}
            updatedText=""
            trend={saleSeries.totalK > 0 ? 'up' : 'none'}
            period={salePeriod}
            onPeriodChange={(p) => setSalePeriod(p as PeriodKey)}
            formatValue={(v) =>
              `Rs. ${Math.round(v * 1000).toLocaleString('en-US')}`
            }
          />

          <PeakChart
            layout="horizontal"
            glow={false}
            width={chartWidth}
            height={176}
            accent="#4ade80"
            data={purchaseSeries.data}
            labels={purchaseSeries.labels}
            value={purchaseSeries.totalK}
            valueSuffix="k"
            decimals={1}
            title="Purchase Payments"
            caption={`${purchaseSeries.count} bills • Supplier payouts (خریداری)`}
            updatedText=""
            trend={purchaseSeries.totalK > 0 ? 'up' : 'none'}
            period={purchasePeriod}
            onPeriodChange={(p) => setPurchasePeriod(p as PeriodKey)}
            formatValue={(v) =>
              `Rs. ${Math.round(v * 1000).toLocaleString('en-US')}`
            }
          />
        </div>
      </div>
    </div>
  );
};
