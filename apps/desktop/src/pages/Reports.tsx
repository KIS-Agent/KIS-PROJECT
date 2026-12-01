import React, { useState, useEffect, useMemo } from 'react';
import {
  Printer,
  Download,
  ShoppingCart,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  Minus,
  Filter,
} from 'lucide-react';
import { formatCurrency } from '@inventory/shared';
import {
  getDateRangeForPreset,
  DatePeriodPreset,
  MONTH_NAMES,
  SHORT_MONTHS,
  getMonthYearRanges,
  calcPercentChange,
} from '../utils/dates';
import { PageHeader } from '../components/ui/PageHeader';
import { TableToolbar } from '../components/ui/TableToolbar';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { MiddleTruncate } from '../components/ui/MiddleTruncate';
import { CompactCurrency } from '../components/ui/CompactCurrency';

interface TransactionRow {
  id: string;
  date: string;
  voucherNo: string;
  accountNo: string;
  accountName: string;
  type: 'PURCHASE' | 'SALE' | 'RECEIPT' | 'PAYMENT' | 'EXPENSE';
  description: string;
  purchaseAmountCents: number;
  saleAmountCents: number;
  debitCents: number;
  creditCents: number;
  runningBalanceCents: number;
}

export const Reports: React.FC = () => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Independent Month & Year filter for the Summary Cards
  const [cardYear, setCardYear] = useState<number>(currentYear);
  const [cardMonth, setCardMonth] = useState<number | 'ALL'>(currentMonth);
  const [cardTransactions, setCardTransactions] = useState<TransactionRow[]>([]);
  const [prevCardTransactions, setPrevCardTransactions] = useState<TransactionRow[]>([]);

  // Table-only filters (below the cards)
  const [periodPreset, setPeriodPreset] = useState<DatePeriodPreset>('thisMonth');
  const initialDates = getDateRangeForPreset('thisMonth');
  const [startDate, setStartDate] = useState(initialDates.startDate);
  const [endDate, setEndDate] = useState(initialDates.endDate);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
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
    async function loadCardData() {
      if (!window.electronAPI) return;
      try {
        const [currData, prevData] = await Promise.all([
          window.electronAPI.getTransactionReport(cardRanges.startDate, cardRanges.endDate),
          window.electronAPI.getTransactionReport(cardRanges.prevStart, cardRanges.prevEnd),
        ]);
        setCardTransactions(currData || []);
        setPrevCardTransactions(prevData || []);
      } catch (err) {
        console.error('Failed to load card summary:', err);
      }
    }
    loadCardData();
  }, [cardRanges.startDate, cardRanges.endDate, cardRanges.prevStart, cardRanges.prevEnd]);

  useEffect(() => {
    async function loadTableData() {
      if (!startDate || !endDate || !window.electronAPI) return;
      setLoading(true);
      try {
        const data = await window.electronAPI.getTransactionReport(startDate, endDate);
        setTransactions(data || []);
      } catch (err) {
        console.error('Failed to load transaction report:', err);
      } finally {
        setLoading(false);
      }
    }
    loadTableData();
  }, [startDate, endDate]);

  const filtered = useMemo(
    () =>
      transactions.filter((t) => {
        if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
        if (!search) return true;
        const term = search.toLowerCase();
        return (
          t.voucherNo.toLowerCase().includes(term) ||
          t.accountName.toLowerCase().includes(term) ||
          t.accountNo.toLowerCase().includes(term) ||
          t.description.toLowerCase().includes(term)
        );
      }),
    [transactions, typeFilter, search]
  );

  // Card totals (driven solely by cardMonth & cardYear)
  const cardPurchases = cardTransactions.reduce((acc, t) => acc + t.purchaseAmountCents, 0);
  const cardSales = cardTransactions.reduce((acc, t) => acc + t.saleAmountCents, 0);
  const cardDebit = cardTransactions.reduce((acc, t) => acc + t.debitCents, 0);
  const cardCredit = cardTransactions.reduce((acc, t) => acc + t.creditCents, 0);

  const prevCardPurchases = prevCardTransactions.reduce((acc, t) => acc + t.purchaseAmountCents, 0);
  const prevCardSales = prevCardTransactions.reduce((acc, t) => acc + t.saleAmountCents, 0);
  const prevCardDebit = prevCardTransactions.reduce((acc, t) => acc + t.debitCents, 0);
  const prevCardCredit = prevCardTransactions.reduce((acc, t) => acc + t.creditCents, 0);

  const purchasesDelta = calcPercentChange(cardPurchases, prevCardPurchases);
  const salesDelta = calcPercentChange(cardSales, prevCardSales);
  const debitDelta = calcPercentChange(cardDebit, prevCardDebit);
  const creditDelta = calcPercentChange(cardCredit, prevCardCredit);

  // Table footer totals (driven by table filters)
  const totalPurchases = filtered.reduce((acc, t) => acc + t.purchaseAmountCents, 0);
  const totalSales = filtered.reduce((acc, t) => acc + t.saleAmountCents, 0);
  const totalDebit = filtered.reduce((acc, t) => acc + t.debitCents, 0);
  const totalCredit = filtered.reduce((acc, t) => acc + t.creditCents, 0);
  const netBalance = totalDebit - totalCredit;

  const exportCSV = () => {
    if (filtered.length === 0) {
      alert('No transactions to export for the selected period.');
      return;
    }

    const headers = [
      'Date',
      'Voucher No',
      'Account No',
      'Account Name',
      'Type',
      'Description / Items & Rates',
      'Purchase Amount (PKR)',
      'Sale Amount (PKR)',
      'Debit (PKR)',
      'Credit (PKR)',
      'Running Balance (PKR)',
    ];

    const rows = filtered.map((t) => [
      `"${t.date}"`,
      `"${t.voucherNo}"`,
      `"${t.accountNo}"`,
      `"${t.accountName.replace(/"/g, '""')}"`,
      `"${t.type}"`,
      `"${t.description.replace(/"/g, '""')}"`,
      t.purchaseAmountCents ? (t.purchaseAmountCents / 100).toFixed(2) : '0.00',
      t.saleAmountCents ? (t.saleAmountCents / 100).toFixed(2) : '0.00',
      t.debitCents ? (t.debitCents / 100).toFixed(2) : '0.00',
      t.creditCents ? (t.creditCents / 100).toFixed(2) : '0.00',
      (t.runningBalanceCents / 100).toFixed(2),
    ]);

    rows.push([
      '"TOTAL"',
      '""',
      '""',
      `"Total (${filtered.length} records)"`,
      '""',
      '""',
      (totalPurchases / 100).toFixed(2),
      (totalSales / 100).toFixed(2),
      (totalDebit / 100).toFixed(2),
      (totalCredit / 100).toFixed(2),
      (netBalance / 100).toFixed(2),
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `monthly-overview-report-${startDate}-to-${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getTypeBadge = (type: TransactionRow['type']) => {
    switch (type) {
      case 'PURCHASE':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
            خریداری (Purchase)
          </span>
        );
      case 'SALE':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]">
            فروخت (Sale)
          </span>
        );
      case 'RECEIPT':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-300">
            وصولی (Receipt)
          </span>
        );
      case 'PAYMENT':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-300">
            ادائیگی (Payment)
          </span>
        );
      case 'EXPENSE':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            خرچہ (Expense)
          </span>
        );
      default:
        return null;
    }
  };

  const columns: ColumnDef<TransactionRow>[] = [
    {
      id: 'date',
      header: 'Date',
      cell: (row) => <span className="font-medium text-slate-700 whitespace-nowrap">{row.date}</span>,
    },
    {
      id: 'voucherNo',
      header: 'Voucher No',
      cell: (row) => (
        <span className="font-mono font-bold text-slate-900 whitespace-nowrap">{row.voucherNo}</span>
      ),
    },
    {
      id: 'accountNo',
      header: 'Account No',
      cell: (row) => (
        <span className="font-mono text-slate-500 whitespace-nowrap">{row.accountNo}</span>
      ),
    },
    {
      id: 'accountName',
      header: 'Party / Account Name',
      cell: (row) => (
        <MiddleTruncate
          text={row.accountName}
          maxLength={24}
          startChars={13}
          endChars={8}
          className="font-bold text-slate-900"
        />
      ),
    },
    {
      id: 'type',
      header: 'Type',
      cell: (row) => getTypeBadge(row.type),
    },
    {
      id: 'description',
      header: 'Description / Commodity Details',
      cell: (row) => (
        <MiddleTruncate
          text={row.description}
          maxLength={34}
          startChars={18}
          endChars={13}
          className="text-slate-700"
        />
      ),
    },
    {
      id: 'purchaseAmountCents',
      header: 'Purchase (Rs.)',
      align: 'right',
      isNumeric: true,
      cell: (row) => (
        <span className="text-slate-800 whitespace-nowrap">
          {row.purchaseAmountCents > 0 ? formatCurrency(row.purchaseAmountCents) : '-'}
        </span>
      ),
    },
    {
      id: 'saleAmountCents',
      header: 'Sale (Rs.)',
      align: 'right',
      isNumeric: true,
      cell: (row) => (
        <span className="font-bold text-[#15803D] whitespace-nowrap">
          {row.saleAmountCents > 0 ? formatCurrency(row.saleAmountCents) : '-'}
        </span>
      ),
    },
    {
      id: 'debitCents',
      header: 'Debit (In)',
      align: 'right',
      isNumeric: true,
      cell: (row) => (
        <span className="font-bold text-sky-700 whitespace-nowrap">
          {row.debitCents > 0 ? `+${formatCurrency(row.debitCents)}` : '-'}
        </span>
      ),
    },
    {
      id: 'creditCents',
      header: 'Credit (Out)',
      align: 'right',
      isNumeric: true,
      cell: (row) => (
        <span className="font-bold text-rose-600 whitespace-nowrap">
          {row.creditCents > 0 ? `-${formatCurrency(row.creditCents)}` : '-'}
        </span>
      ),
    },
    {
      id: 'runningBalanceCents',
      header: 'Balance (Rs.)',
      align: 'right',
      isNumeric: true,
      cell: (row) => (
        <span
          className={`font-bold whitespace-nowrap ${
            row.runningBalanceCents >= 0 ? 'text-[#15803D]' : 'text-rose-600'
          }`}
        >
          {formatCurrency(row.runningBalanceCents)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Header & Top Action Bar */}
      <PageHeader
        title="Monthly Overview & Transaction Reports"
        urduTitle="(ماہانہ تجارتی و کھاتہ رپورٹ)"
        description="Complete transaction ledger summary: buyers, sellers, item details, purchases, sales, debit, credit & balances"
        action={
          <div className="flex items-center gap-2 print:hidden">
            <button
              onClick={exportCSV}
              className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 shadow-xs rounded-xl text-xs font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Print Report</span>
            </button>
          </div>
        }
      />

      {/* 2. Summary KPI Overview (Independent Month & Year Filter) */}
      <div className="space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="text-xs font-semibold text-slate-600">
            {cardMonth === 'ALL'
              ? `Yearly Overview — ${cardYear}`
              : `Monthly Overview — ${MONTH_NAMES[cardMonth]} ${cardYear}`}{' '}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Total Purchases (خریداری)',
              cents: cardPurchases,
              prefix: undefined,
              valueColor: 'text-slate-900',
              sub: 'Total inbound grain stock value',
              icon: <ShoppingCart className="w-4 h-4" />,
              iconWrap: 'bg-amber-50 text-amber-700 border-amber-200',
              delta: purchasesDelta,
            },
            {
              label:
                cardMonth === 'ALL'
                  ? `Revenue — ${cardYear} (فروخت)`
                  : `Current Revenue — ${SHORT_MONTHS[cardMonth]} (فروخت)`,
              cents: cardSales,
              prefix: undefined,
              valueColor: 'text-[#15803D]',
              sub: 'Total customer revenue invoiced',
              icon: <TrendingUp className="w-4 h-4" />,
              iconWrap: 'bg-emerald-50 text-[#15803D] border-emerald-200',
              delta: salesDelta,
            },
            {
              label: 'Total Debit Inflow (آمدن)',
              cents: cardDebit,
              prefix: '+' as const,
              valueColor: 'text-sky-700',
              sub: 'Sales revenue + customer collections',
              icon: <ArrowDownLeft className="w-4 h-4" />,
              iconWrap: 'bg-sky-50 text-sky-700 border-sky-200',
              delta: debitDelta,
            },
            {
              label: 'Total Credit Outflow (خرچ)',
              cents: cardCredit,
              prefix: '-' as const,
              valueColor: 'text-rose-600',
              sub: 'Purchases + supplier payments + expenses',
              icon: <ArrowUpRight className="w-4 h-4" />,
              iconWrap: 'bg-rose-50 text-rose-600 border-rose-200',
              delta: creditDelta,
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

      {/* 3. Table Filters Section (below cards — filters table only) */}
      <div className="bg-white border border-slate-200/90 shadow-xs p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 print:hidden">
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

        <div className="flex flex-wrap items-center gap-2 text-xs">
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

      {/* 4. Table Toolbar with Filters */}
      <TableToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search voucher, party, or commodity..."
        totalCount={transactions.length}
        filteredCount={filtered.length}
        filters={
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-emerald-600 shadow-xs"
            >
              <option value="ALL">All Transactions ({transactions.length})</option>
              <option value="PURCHASE">Purchases Only</option>
              <option value="SALE">Sales Only</option>
              <option value="RECEIPT">Customer Receipts Only</option>
              <option value="PAYMENT">Supplier Payments Only</option>
              <option value="EXPENSE">Shop Expenses Only</option>
            </select>
          </div>
        }
      />

      {/* 5. Printable Header (Visible only when printed) */}
      <div className="hidden print:block p-6 border-b-2 border-slate-800 bg-white">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-black text-slate-900">خالد ارشاد کمیشن ایجنٹس</h1>
            <div className="text-sm font-bold text-slate-700">Khalid Irshad Commission Agents - Grain Market</div>
            <div className="text-xs text-slate-500 mt-1">Monthly Transaction Ledger & Summary Statement</div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div>
              <strong>Reporting Period:</strong> {startDate} to {endDate}
            </div>
            <div>
              <strong>Generated On:</strong> {new Date().toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* 6. DataTable with Footer Totals */}
      <DataTable<TransactionRow>
        variant="navyGrid"
        data={filtered}
        columns={columns}
        getRowId={(row) => `${row.type}-${row.id}`}
        loading={loading}
        emptyMessage="No transactions recorded for the selected period"
        emptySubMessage="Purchases, sales, customer receipts, and payments recorded in this date range will display here."
        footer={
          filtered.length > 0 ? (
            <tr className="divide-x divide-slate-200">
              <td colSpan={6} className="py-3 px-4 uppercase tracking-wider text-right text-slate-800">
                TOTAL SUMMARY ({filtered.length} TRANSACTIONS):
              </td>
              <td className="py-3 px-4 text-right font-mono text-slate-900">
                {formatCurrency(totalPurchases)}
              </td>
              <td className="py-3 px-4 text-right font-mono text-[#15803D]">
                {formatCurrency(totalSales)}
              </td>
              <td className="py-3 px-4 text-right font-mono text-sky-700">
                +{formatCurrency(totalDebit)}
              </td>
              <td className="py-3 px-4 text-right font-mono text-rose-600">
                -{formatCurrency(totalCredit)}
              </td>
              <td
                className={`py-3 px-4 text-right font-mono font-extrabold ${
                  netBalance >= 0 ? 'text-[#15803D]' : 'text-rose-600'
                }`}
              >
                {formatCurrency(netBalance)}
              </td>
            </tr>
          ) : undefined
        }
      />
    </div>
  );
};
