import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Calendar,
  Filter,
} from 'lucide-react';
import {
  CashLedgerEntry,
  formatCurrency,
} from '@inventory/shared';
import { getDateRangeForPreset, DatePeriodPreset } from '../utils/dates';

export const Cashbook: React.FC = () => {
  const [periodPreset, setPeriodPreset] = useState<DatePeriodPreset>('thisMonth');
  const initialDates = getDateRangeForPreset('thisMonth');
  const [startDate, setStartDate] = useState(initialDates.startDate);
  const [endDate, setEndDate] = useState(initialDates.endDate);
  const [selectedMethod, setSelectedMethod] = useState('');
  const [entries, setEntries] = useState<CashLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const handlePresetChange = (preset: DatePeriodPreset) => {
    setPeriodPreset(preset);
    if (preset !== 'custom') {
      const range = getDateRangeForPreset(preset);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const loadCashbook = async () => {
    if (!startDate || !endDate || !window.electronAPI) return;
    setLoading(true);
    try {
      const list = await window.electronAPI.getCashbook({
        startDate,
        endDate,
        paymentMethod: selectedMethod || undefined,
      });
      setEntries(list || []);
    } catch (err) {
      console.error('Failed to load cashbook:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCashbook();
  }, [startDate, endDate, selectedMethod]);

  const totalIn = entries
    .filter((e) => e.direction === 'IN')
    .reduce((acc, e) => acc + e.amountCents, 0);

  const totalOut = entries
    .filter((e) => e.direction === 'OUT')
    .reduce((acc, e) => acc + e.amountCents, 0);

  const closingBalance = entries.length > 0 ? entries[entries.length - 1].runningBalanceCents : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">
              Daily Cashbook & Liquid Funds
            </h1>
            <span dir="rtl" className="font-urdu text-sm font-bold text-[#15803D]">
              (روزنامچہ و روکڑ کھاتہ)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Auditable cash received, cash disbursed, and real-time running liquid ledger
          </p>
        </div>

        {/* Payment Method Filter */}
        <div className="flex items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={selectedMethod}
            onChange={(e) => setSelectedMethod(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
          >
            <option value="">All Payment Modes</option>
            <option value="CASH">Cash (نقد)</option>
            <option value="BANK_TRANSFER">Bank Transfer (بینک)</option>
            <option value="CHECK">Cheque (چیک)</option>
            <option value="ONLINE">Online Payment</option>
          </select>
        </div>
      </div>

      {/* Date Presets & Manual Filter Bar */}
      <div className="bg-white border border-slate-200/80 shadow-sm p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            { id: 'today', label: 'Today (آج)' },
            { id: 'last7', label: 'Last 7 Days (پچھلے 7 دن)' },
            { id: 'thisMonth', label: 'This Month (موجودہ مہینہ)' },
            { id: 'prevMonth', label: 'Previous Month (پچھلا مہینہ)' },
            { id: 'custom', label: 'Custom Range' },
          ].map((preset) => (
            <button
              key={preset.id}
              onClick={() => handlePresetChange(preset.id as DatePeriodPreset)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                periodPreset === preset.id
                  ? 'bg-[#15803D] text-white shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Select Dates:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setStartDate(e.target.value);
            }}
            className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
          />
          <span className="text-slate-400 font-medium">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setEndDate(e.target.value);
            }}
            className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Inflow (Cash In / وصولی)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#15803D] border border-emerald-200 flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-extrabold text-[#15803D] tracking-tight">
            +{formatCurrency(totalIn)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Sales receipts & customer collections</div>
        </div>

        <div className="bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Outflow (Cash Out / ادائیگی)</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-extrabold text-rose-600 tracking-tight">
            -{formatCurrency(totalOut)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Vendor payments & shop expenses</div>
        </div>

        <div className="bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Closing Liquid Balance (روکڑ باقی)</span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`mt-3 text-2xl font-extrabold tracking-tight ${
              closingBalance >= 0 ? 'text-slate-900' : 'text-rose-600'
            }`}
          >
            {formatCurrency(closingBalance)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Net funds in cash drawer & bank</div>
        </div>
      </div>

      {/* Cashbook Ledger Table */}
      <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Reference Doc</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Cash In (Rs.)</th>
                <th className="py-3 px-4 text-right">Cash Out (Rs.)</th>
                <th className="py-3 px-4 text-right font-bold text-slate-900">Running Balance (Rs.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 text-slate-700 font-medium">{e.entryDate}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        e.direction === 'IN'
                          ? 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {e.direction === 'IN' ? 'آمدن (IN)' : 'خرچ (OUT)'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-800 font-medium">{e.description}</td>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{e.referenceDocNo || '-'}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                      {e.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-[#15803D]">
                    {e.direction === 'IN' ? formatCurrency(e.amountCents) : '-'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                    {e.direction === 'OUT' ? formatCurrency(e.amountCents) : '-'}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono font-bold ${
                      e.runningBalanceCents >= 0 ? 'text-slate-900' : 'text-rose-600'
                    }`}
                  >
                    {formatCurrency(e.runningBalanceCents)}
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 font-medium">
                    {loading ? 'Loading cashbook ledger...' : 'No cashbook records found for the selected period.'}
                  </td>
                </tr>
              )}
            </tbody>

            {/* Table Footer Totals */}
            {entries.length > 0 && (
              <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900 text-xs">
                <tr>
                  <td colSpan={5} className="py-3 px-4 text-right uppercase tracking-wider">
                    PERIOD SUMMARY ({entries.length} TRANSACTIONS):
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#15803D]">
                    +{formatCurrency(totalIn)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-rose-600">
                    -{formatCurrency(totalOut)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono font-extrabold ${
                      closingBalance >= 0 ? 'text-slate-900' : 'text-rose-600'
                    }`}
                  >
                    {formatCurrency(closingBalance)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};
