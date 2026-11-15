import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Printer,
  Download,
  Calendar,
  TrendingUp,
  Boxes,
  Users,
  Wallet,
} from 'lucide-react';
import {
  FinancialSummary,
  formatCurrency,
} from '@inventory/shared';

export const Reports: React.FC = () => {
  const [periodPreset, setPeriodPreset] = useState<'today' | 'last7' | 'thisMonth' | 'prevMonth' | 'custom'>('thisMonth');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [monthlyData, setMonthlyData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Set date ranges according to presets
  useEffect(() => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    if (periodPreset === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (periodPreset === 'last7') {
      const past = new Date();
      past.setDate(past.getDate() - 7);
      setStartDate(past.toISOString().slice(0, 10));
      setEndDate(today);
    } else if (periodPreset === 'thisMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      setStartDate(firstDay);
      setEndDate(today);
    } else if (periodPreset === 'prevMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 10);
      const lastDay = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().slice(0, 10);
      setStartDate(firstDay);
      setEndDate(lastDay);
    }
  }, [periodPreset]);

  const loadReports = async () => {
    if (!startDate || !endDate || !window.electronAPI) return;
    setLoading(true);
    try {
      const year = new Date().getFullYear();
      const [sum, mData] = await Promise.all([
        window.electronAPI.getFinancialSummary(startDate, endDate),
        window.electronAPI.getMonthlyReport(year),
      ]);
      setSummary(sum);
      setMonthlyData(mData);
    } catch (err) {
      console.error('Failed to load reports:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [startDate, endDate]);

  const exportCSV = () => {
    if (!summary) return;
    const rows = [
      ['Metric', 'Amount (PKR)'],
      ['Period Start', summary.periodStart],
      ['Period End', summary.periodEnd],
      ['Gross Revenue (Sales)', (summary.totalSalesCents / 100).toFixed(2)],
      ['Cost of Goods Sold (COGS)', (summary.costOfGoodsSoldCents / 100).toFixed(2)],
      ['Gross Trading Profit', (summary.grossProfitCents / 100).toFixed(2)],
      ['Operating Expenses (Dukan)', (summary.operatingExpensesCents / 100).toFixed(2)],
      ['Estimated Net Profit', (summary.netProfitCents / 100).toFixed(2)],
      ['Cash Received', (summary.cashReceivedCents / 100).toFixed(2)],
      ['Cash Disbursed', (summary.cashPaidCents / 100).toFixed(2)],
      ['Closing Cash Balance', (summary.closingCashCents / 100).toFixed(2)],
      ['Outstanding Trade Receivables', (summary.totalReceivablesCents / 100).toFixed(2)],
      ['Outstanding Trade Payables', (summary.totalPayablesCents / 100).toFixed(2)],
      ['Total Stock Inventory Valuation', (summary.totalStockValuationCents / 100).toFixed(2)],
    ];

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `financial-report-${summary.periodStart}-to-${summary.periodEnd}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl print:hidden">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide">Financial & Trading Reports</h1>
          <p className="text-xs text-slate-400 mt-0.5">Audited Profit & Loss, Balance Position, and COGS Reconciliation</p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={exportCSV}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-sky-950 transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Filter Presets (Hidden in print) */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { id: 'today', label: 'Today' },
            { id: 'last7', label: 'Last 7 Days' },
            { id: 'thisMonth', label: 'This Month' },
            { id: 'prevMonth', label: 'Previous Month' },
            { id: 'custom', label: 'Custom Range' },
          ].map((preset) => (
            <button
              key={preset.id}
              onClick={() => setPeriodPreset(preset.id as any)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                periodPreset === preset.id
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setStartDate(e.target.value);
            }}
            className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
          />
          <span className="text-slate-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setEndDate(e.target.value);
            }}
            className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
          />
        </div>
      </div>

      {/* Printable Report Section */}
      <div className="printable-area space-y-6">
        {/* Printable Header */}
        <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-6">
          <h1 className="text-2xl font-black uppercase text-slate-900">ENTERPRISE FINANCIAL STATEMENT</h1>
          <div className="text-xs text-slate-600 mt-1">
            Reporting Period: {startDate} to {endDate}
          </div>
        </div>

        {/* P&L Breakdown Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 print:border-slate-300 print:bg-white print:text-slate-900">
          <h2 className="text-sm font-bold text-white mb-4 border-b border-slate-800 pb-2 print:text-slate-900 print:border-slate-300">
            Profit & Loss Statement (Trading Account)
          </h2>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center py-2 border-b border-slate-800/60 print:border-slate-200">
              <span className="text-slate-300 font-medium print:text-slate-700">Gross Sales Revenue:</span>
              <span className="text-sm font-bold text-white font-mono print:text-slate-900">
                {summary ? formatCurrency(summary.totalSalesCents) : '...'}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-slate-800/60 print:border-slate-200">
              <span className="text-slate-300 font-medium print:text-slate-700">
                Less: Cost of Goods Sold (COGS at Weighted Average Acquisition Cost):
              </span>
              <span className="text-sm font-bold text-rose-400 font-mono print:text-rose-700">
                {summary ? `-${formatCurrency(summary.costOfGoodsSoldCents)}` : '...'}
              </span>
            </div>

            <div className="flex justify-between items-center py-3 bg-slate-950/60 px-3 rounded-xl border border-slate-800 print:bg-slate-50 print:border-slate-200">
              <span className="text-slate-200 font-bold text-xs uppercase tracking-wider print:text-slate-800">
                Gross Trading Profit:
              </span>
              <span className="text-base font-bold text-emerald-400 font-mono print:text-emerald-700">
                {summary ? formatCurrency(summary.grossProfitCents) : '...'}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-slate-800/60 print:border-slate-200">
              <span className="text-slate-300 font-medium print:text-slate-700">
                Less: Operating Shop Expenses (Dukan Expenses):
              </span>
              <span className="text-sm font-bold text-rose-400 font-mono print:text-rose-700">
                {summary ? `-${formatCurrency(summary.operatingExpensesCents)}` : '...'}
              </span>
            </div>

            <div className="flex justify-between items-center py-4 bg-sky-950/40 px-4 rounded-xl border border-sky-800/50 print:bg-slate-100 print:border-slate-400">
              <div>
                <div className="text-sm font-black text-white uppercase tracking-wider print:text-slate-900">
                  Estimated Net Business Profit
                </div>
                <div className="text-[10px] text-slate-400 print:text-slate-600">Net operating earnings for period</div>
              </div>
              <div className="text-xl font-black text-sky-400 font-mono print:text-slate-900">
                {summary ? formatCurrency(summary.netProfitCents) : '...'}
              </div>
            </div>
          </div>
        </div>

        {/* Balance Sheet / Trade Assets & Liabilities */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Current Trading Assets */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 print:border-slate-300 print:bg-white print:text-slate-900">
            <h3 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-4">Current Trading Assets</h3>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-800/60 print:border-slate-200">
                <span className="text-slate-400 print:text-slate-600">Liquid Cash & Bank Funds:</span>
                <span className="font-mono font-bold text-white print:text-slate-900">
                  {summary ? formatCurrency(summary.closingCashCents) : '...'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800/60 print:border-slate-200">
                <span className="text-slate-400 print:text-slate-600">Trade Receivables (Customers):</span>
                <span className="font-mono font-bold text-white print:text-slate-900">
                  {summary ? formatCurrency(summary.totalReceivablesCents) : '...'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800/60 print:border-slate-200">
                <span className="text-slate-400 print:text-slate-600">Stock Inventory Valuation:</span>
                <span className="font-mono font-bold text-white print:text-slate-900">
                  {summary ? formatCurrency(summary.totalStockValuationCents) : '...'}
                </span>
              </div>
              <div className="flex justify-between pt-2 font-bold text-emerald-400">
                <span>Total Current Assets:</span>
                <span className="font-mono">
                  {summary
                    ? formatCurrency(
                        summary.closingCashCents +
                          summary.totalReceivablesCents +
                          summary.totalStockValuationCents
                      )
                    : '...'}
                </span>
              </div>
            </div>
          </div>

          {/* Current Liabilities */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 print:border-slate-300 print:bg-white print:text-slate-900">
            <h3 className="text-xs font-bold text-rose-400 uppercase tracking-wider mb-4">Current Liabilities</h3>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-800/60 print:border-slate-200">
                <span className="text-slate-400 print:text-slate-600">Trade Payables (Suppliers / Vendors):</span>
                <span className="font-mono font-bold text-rose-400 print:text-rose-700">
                  {summary ? formatCurrency(summary.totalPayablesCents) : '...'}
                </span>
              </div>
              <div className="flex justify-between pt-2 font-bold text-sky-400">
                <span>Net Working Capital:</span>
                <span className="font-mono">
                  {summary
                    ? formatCurrency(
                        summary.closingCashCents +
                          summary.totalReceivablesCents +
                          summary.totalStockValuationCents -
                          summary.totalPayablesCents
                      )
                    : '...'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Monthly Performance Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 print:border-slate-300 print:bg-white print:text-slate-900">
          <h3 className="text-sm font-bold text-white mb-4 print:text-slate-900">Annual Monthly Overview</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/80 text-slate-400 font-medium print:border-slate-300 print:bg-slate-100 print:text-slate-700">
                  <th className="py-2.5 px-3">Month</th>
                  <th className="py-2.5 px-3 text-right">Purchases</th>
                  <th className="py-2.5 px-3 text-right">Sales</th>
                  <th className="py-2.5 px-3 text-right">Gross Profit</th>
                  <th className="py-2.5 px-3 text-right">Expenses</th>
                  <th className="py-2.5 px-3 text-right font-bold text-slate-200 print:text-slate-900">Net Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 print:divide-slate-200">
                {monthlyData.map((m) => (
                  <tr key={m.month} className="hover:bg-slate-800/30">
                    <td className="py-2 px-3 font-mono text-slate-300 print:text-slate-800">{m.month}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-400">{formatCurrency(m.purchasesCents)}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-200">{formatCurrency(m.salesCents)}</td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-400">{formatCurrency(m.grossProfitCents)}</td>
                    <td className="py-2 px-3 text-right font-mono text-rose-400">{formatCurrency(m.expensesCents)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-white print:text-slate-900">
                      {formatCurrency(m.netProfitCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
