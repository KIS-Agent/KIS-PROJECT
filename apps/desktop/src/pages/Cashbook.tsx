import React, { useState, useEffect } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Filter,
} from 'lucide-react';
import {
  CashLedgerEntry,
  formatCurrency,
} from '@inventory/shared';
import { getDateRangeForPreset, DatePeriodPreset } from '../utils/dates';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { MiddleTruncate } from '../components/ui/MiddleTruncate';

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

  const columns: ColumnDef<CashLedgerEntry>[] = [
    {
      id: 'entryDate',
      header: 'Date',
      cell: (row) => (
        <span className="font-medium text-slate-700 whitespace-nowrap">{row.entryDate}</span>
      ),
    },
    {
      id: 'direction',
      header: 'Type',
      cell: (row) => (
        <span
          className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold ${
            row.direction === 'IN'
              ? 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
              : 'bg-rose-50 text-rose-700 border border-rose-200'
          }`}
        >
          {row.direction === 'IN' ? 'آمدن (IN)' : 'خرچ (OUT)'}
        </span>
      ),
    },
    {
      id: 'description',
      header: 'Description',
      cell: (row) => (
        <MiddleTruncate
          text={row.description}
          maxLength={38}
          startChars={20}
          endChars={14}
          className="text-slate-800"
        />
      ),
    },
    {
      id: 'referenceDocNo',
      header: 'Reference Doc',
      cell: (row) => (
        <span className="font-mono font-bold text-slate-900 whitespace-nowrap">
          {row.referenceDocNo || '-'}
        </span>
      ),
    },
    {
      id: 'paymentMethod',
      header: 'Method',
      cell: (row) => (
        <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
          {row.paymentMethod}
        </span>
      ),
    },
    {
      id: 'cashIn',
      header: 'Cash In (Rs.)',
      align: 'right',
      isNumeric: true,
      cell: (row) => (
        <span className="font-bold text-[#15803D] whitespace-nowrap">
          {row.direction === 'IN' ? `+${formatCurrency(row.amountCents)}` : '-'}
        </span>
      ),
    },
    {
      id: 'cashOut',
      header: 'Cash Out (Rs.)',
      align: 'right',
      isNumeric: true,
      cell: (row) => (
        <span className="font-bold text-rose-600 whitespace-nowrap">
          {row.direction === 'OUT' ? `-${formatCurrency(row.amountCents)}` : '-'}
        </span>
      ),
    },
    {
      id: 'runningBalanceCents',
      header: 'Running Balance (Rs.)',
      align: 'right',
      isNumeric: true,
      cell: (row) => (
        <span
          className={`font-bold whitespace-nowrap ${
            row.runningBalanceCents >= 0 ? 'text-slate-900' : 'text-rose-600'
          }`}
        >
          {formatCurrency(row.runningBalanceCents)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Daily Cashbook & Liquid Funds"
        urduTitle="(روزنامچہ و روکڑ کھاتہ)"
        description="Auditable cash received, cash disbursed, and real-time running liquid ledger"
        action={
          <div className="flex items-center gap-2 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedMethod}
              onChange={(e) => setSelectedMethod(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 text-xs focus:outline-none focus:border-emerald-600 shadow-xs"
            >
              <option value="">All Payment Modes</option>
              <option value="CASH">Cash (نقد)</option>
              <option value="BANK_TRANSFER">Bank Transfer (بینک)</option>
              <option value="CHECK">Cheque (چیک)</option>
              <option value="ONLINE">Online Payment</option>
            </select>
          </div>
        }
      />

      {/* Date Presets & Manual Filter Bar */}
      <div className="bg-white border border-slate-200/90 shadow-xs p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<DatePeriodPreset>
          value={periodPreset}
          onChange={handlePresetChange}
          options={[
            { id: 'today', label: 'Today (آج)' },
            { id: 'last7', label: 'Last 7 Days (پچھلے 7 دن)' },
            { id: 'thisMonth', label: 'This Month (موجودہ مہینہ)' },
            { id: 'prevMonth', label: 'Previous Month (پچھلا مہینہ)' },
            { id: 'custom', label: 'Custom Range' },
          ]}
        />

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium whitespace-nowrap">Select Dates:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setStartDate(e.target.value);
            }}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
          />
          <span className="text-slate-400 font-medium">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setEndDate(e.target.value);
            }}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/90 shadow-xs p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Inflow (Cash In / وصولی)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#15803D] border border-emerald-200 flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-extrabold text-[#15803D] tracking-tight">
            +{formatCurrency(totalIn)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Sales receipts & customer collections</div>
        </div>

        <div className="bg-white border border-slate-200/90 shadow-xs p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Outflow (Cash Out / ادائیگی)</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-extrabold text-rose-600 tracking-tight">
            -{formatCurrency(totalOut)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Vendor payments & shop expenses</div>
        </div>

        <div className="bg-white border border-slate-200/90 shadow-xs p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Closing Liquid Balance (روکڑ باقی)</span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`mt-2 text-xl font-extrabold tracking-tight ${
              closingBalance >= 0 ? 'text-slate-900' : 'text-rose-600'
            }`}
          >
            {formatCurrency(closingBalance)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Net funds in cash drawer & bank</div>
        </div>
      </div>

      {/* Cashbook Ledger Table */}
      <DataTable<CashLedgerEntry>
        data={entries}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
        emptyMessage="No cashbook records found for the selected period"
        emptySubMessage="Recorded payments, receipts, and cash adjustments will appear here."
        footer={
          entries.length > 0 ? (
            <tr>
              <td colSpan={5} className="py-3 px-4 text-right uppercase tracking-wider text-slate-800">
                PERIOD SUMMARY ({entries.length} TRANSACTIONS):
              </td>
              <td className="py-3 px-4 text-right font-mono font-bold text-[#15803D]">
                +{formatCurrency(totalIn)}
              </td>
              <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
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
          ) : undefined
        }
      />
    </div>
  );
};
