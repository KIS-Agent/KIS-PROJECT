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

export const Cashbook: React.FC = () => {
  const [entries, setEntries] = useState<CashLedgerEntry[]>([]);
  const [startDate, setStartDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedMethod, setSelectedMethod] = useState('');
  const [loading, setLoading] = useState(true);

  const loadCashbook = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const list = await window.electronAPI.getCashbook({
        startDate,
        endDate,
        paymentMethod: selectedMethod || undefined,
      });
      setEntries(list);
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide">Cashbook & Liquid Funds</h1>
          <p className="text-xs text-slate-400 mt-0.5">Auditable cash received, cash disbursed, and real-time ledger</p>
        </div>

        {/* Date Filters */}
        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
          />
          <span className="text-slate-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Inflow (Received)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-950/80 border border-emerald-800/60 flex items-center justify-center text-emerald-400">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-emerald-400 tracking-tight">
            +{formatCurrency(totalIn)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Sales receipts & collections</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Outflow (Paid)</span>
            <div className="w-8 h-8 rounded-lg bg-rose-950/80 border border-rose-800/60 flex items-center justify-center text-rose-400">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-rose-400 tracking-tight">
            -{formatCurrency(totalOut)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Vendor payments & shop expenses</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Closing Liquid Balance</span>
            <div className="w-8 h-8 rounded-lg bg-sky-950/80 border border-sky-800/60 flex items-center justify-center text-sky-400">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-white tracking-tight">
            {formatCurrency(closingBalance)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Net in cash & bank accounts</div>
        </div>
      </div>

      {/* Cashbook Ledger Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/80 text-slate-400 font-medium">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Reference Doc</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Cash In</th>
                <th className="py-3 px-4 text-right">Cash Out</th>
                <th className="py-3 px-4 text-right font-bold text-slate-200">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {entries.map((e) => (
                <tr key={e.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-4 text-slate-300">{e.entryDate}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        e.direction === 'IN'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/40'
                          : 'bg-rose-950 text-rose-400 border border-rose-800/40'
                      }`}
                    >
                      {e.direction}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-200">{e.description}</td>
                  <td className="py-3 px-4 font-mono text-slate-400">{e.referenceDocNo || '-'}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                      {e.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-400 font-medium">
                    {e.direction === 'IN' ? formatCurrency(e.amountCents) : '-'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-rose-400 font-medium">
                    {e.direction === 'OUT' ? formatCurrency(e.amountCents) : '-'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-white">
                    {formatCurrency(e.runningBalanceCents)}
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading ledger...' : 'No cashbook records for selected period.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
