import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  Minus,
  Wallet,
  Filter,
} from 'lucide-react';
import {
  CashLedgerEntry,
  formatCurrency,
} from '@inventory/shared';
import {
  getDateRangeForPreset,
  DatePeriodPreset,
  MONTH_NAMES,
  getMonthYearRanges,
  calcPercentChange,
} from '../utils/dates';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { MiddleTruncate } from '../components/ui/MiddleTruncate';
import { CompactCurrency } from '../components/ui/CompactCurrency';

export const Cashbook: React.FC = () => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Independent Month & Year filter for the KPI Cards
  const [cardYear, setCardYear] = useState<number>(currentYear);
  const [cardMonth, setCardMonth] = useState<number | 'ALL'>(currentMonth);
  const [cardEntries, setCardEntries] = useState<CashLedgerEntry[]>([]);
  const [prevCardEntries, setPrevCardEntries] = useState<CashLedgerEntry[]>([]);

  // Table-only filters (below the cards)
  const [periodPreset, setPeriodPreset] = useState<DatePeriodPreset>('thisMonth');
  const initialDates = getDateRangeForPreset('thisMonth');
  const [startDate, setStartDate] = useState(initialDates.startDate);
  const [endDate, setEndDate] = useState(initialDates.endDate);
  const [selectedMethod, setSelectedMethod] = useState('');
  const [entries, setEntries] = useState<CashLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const yearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = currentYear + 1; y >= currentYear - 5; y--) {
      years.push(y);
    }
    return years;
  }, [currentYear]);

  const cardRanges = useMemo(() => getMonthYearRanges(cardMonth, cardYear), [cardMonth, cardYear]);

  const handlePresetChange = (preset: DatePeriodPreset) => {
    setPeriodPreset(preset);
    if (preset !== 'custom') {
      const range = getDateRangeForPreset(preset);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  useEffect(() => {
    async function loadCardCashbook() {
      if (!window.electronAPI) return;
      try {
        const [currList, prevList] = await Promise.all([
          window.electronAPI.getCashbook({
            startDate: cardRanges.startDate,
            endDate: cardRanges.endDate,
          }),
          window.electronAPI.getCashbook({
            startDate: cardRanges.prevStart,
            endDate: cardRanges.prevEnd,
          }),
        ]);
        setCardEntries(currList || []);
        setPrevCardEntries(prevList || []);
      } catch (err) {
        console.error('Failed to load cashbook card summary:', err);
      }
    }
    loadCardCashbook();
  }, [cardRanges.startDate, cardRanges.endDate, cardRanges.prevStart, cardRanges.prevEnd]);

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

  // Card totals (driven solely by cardMonth & cardYear)
  const cardIn = cardEntries.filter((e) => e.direction === 'IN').reduce((acc, e) => acc + e.amountCents, 0);
  const cardOut = cardEntries.filter((e) => e.direction === 'OUT').reduce((acc, e) => acc + e.amountCents, 0);
  const cardClosing = cardEntries.length > 0 ? cardEntries[cardEntries.length - 1].runningBalanceCents : 0;

  const prevCardIn = prevCardEntries.filter((e) => e.direction === 'IN').reduce((acc, e) => acc + e.amountCents, 0);
  const prevCardOut = prevCardEntries.filter((e) => e.direction === 'OUT').reduce((acc, e) => acc + e.amountCents, 0);
  const prevCardClosing = prevCardEntries.length > 0 ? prevCardEntries[prevCardEntries.length - 1].runningBalanceCents : 0;

  const inDelta = calcPercentChange(cardIn, prevCardIn);
  const outDelta = calcPercentChange(cardOut, prevCardOut);
  const closingDelta = calcPercentChange(cardClosing, prevCardClosing);

  // Table footer totals (driven by table filters)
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
          className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
            row.direction === 'IN'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
        >
          {row.direction === 'IN' ? '(IN) آمدن' : '(OUT) خرچ'}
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

      {/* KPI Cards (Independent Month & Year Filter) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="text-xs font-semibold text-slate-600">
            {cardMonth === 'ALL'
              ? `Yearly Cashbook Summary — ${cardYear}`
              : `Monthly Cashbook Summary — ${MONTH_NAMES[cardMonth]} ${cardYear}`}{' '}
            <span className="text-slate-400 font-normal">({cardRanges.compareLabel})</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <select
              aria-label="Card Month"
              value={cardMonth}
              onChange={(e) => setCardMonth(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-emerald-600 shadow-xs"
            >
              <option value="ALL">All Months (پورا سال)</option>
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}
                </option>
              ))}
            </select>
            <select
              aria-label="Card Year"
              value={cardYear}
              onChange={(e) => setCardYear(Number(e.target.value))}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-emerald-600 shadow-xs"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              label: 'Total Inflow (Cash In / وصولی)',
              cents: cardIn,
              prefix: '+' as const,
              valueColor: 'text-[#15803D]',
              sub: 'Sales receipts & customer collections',
              icon: <ArrowDownLeft className="w-4 h-4" />,
              iconWrap: 'bg-emerald-50 text-[#15803D] border-emerald-200',
              delta: inDelta,
            },
            {
              label: 'Total Outflow (Cash Out / ادائیگی)',
              cents: cardOut,
              prefix: '-' as const,
              valueColor: 'text-rose-600',
              sub: 'Vendor payments & shop expenses',
              icon: <ArrowUpRight className="w-4 h-4" />,
              iconWrap: 'bg-rose-50 text-rose-600 border-rose-200',
              delta: outDelta,
            },
            {
              label: 'Closing Liquid Balance (روکڑ باقی)',
              cents: cardClosing,
              prefix: undefined,
              valueColor: cardClosing >= 0 ? 'text-slate-900' : 'text-rose-600',
              sub: 'Net funds in cash drawer & bank',
              icon: <Wallet className="w-4 h-4" />,
              iconWrap: 'bg-sky-50 text-sky-700 border-sky-200',
              delta: closingDelta,
            },
          ].map((card) => (
            <div key={card.label} className="bg-white border border-slate-200/90 shadow-xs p-4 rounded-2xl">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>{card.label}</span>
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${card.iconWrap}`}>
                  {card.icon}
                </div>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <CompactCurrency
                  cents={card.cents}
                  prefix={card.prefix}
                  className={`text-xl font-extrabold tracking-tight ${card.valueColor}`}
                />
                <span
                  className={`inline-flex items-center gap-0.5 text-[11px] font-bold whitespace-nowrap ${
                    card.delta.direction === 'up'
                      ? 'text-[#15803D]'
                      : card.delta.direction === 'down'
                        ? 'text-rose-600'
                        : 'text-slate-400'
                  }`}
                  title={cardRanges.compareLabel}
                >
                  {card.delta.direction === 'up' ? (
                    <ArrowUp className="w-3 h-3" />
                  ) : card.delta.direction === 'down' ? (
                    <ArrowDown className="w-3 h-3" />
                  ) : (
                    <Minus className="w-3 h-3" />
                  )}
                  <span>{card.delta.pct.toFixed(1)}%</span>
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {card.sub} • {cardRanges.compareLabel}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Table Filters Section (below cards — filters table only) */}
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

      {/* Cashbook Ledger Table */}
      <DataTable<CashLedgerEntry>
        variant="navyGrid"
        data={entries}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
        emptyMessage="No cashbook records found for the selected period"
        emptySubMessage="Recorded payments, receipts, and cash adjustments will appear here."
        footer={
          entries.length > 0 ? (
            <tr className="divide-x divide-slate-200">
              <td colSpan={5} className="py-3 px-4 text-right uppercase tracking-wider text-slate-800">
                PERIOD SUMMARY ({entries.length} TRANSACTIONS):
              </td>
              <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600">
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
