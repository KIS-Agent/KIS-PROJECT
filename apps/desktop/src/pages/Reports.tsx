import React, { useState, useEffect } from 'react';
import {
  Printer,
  Download,
  ShoppingCart,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
} from 'lucide-react';
import { formatCurrency } from '@inventory/shared';
import { getDateRangeForPreset, DatePeriodPreset } from '../utils/dates';
import { PageHeader } from '../components/ui/PageHeader';
import { TableToolbar } from '../components/ui/TableToolbar';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { MiddleTruncate } from '../components/ui/MiddleTruncate';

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
  const [periodPreset, setPeriodPreset] = useState<DatePeriodPreset>('thisMonth');
  const initialDates = getDateRangeForPreset('thisMonth');
  const [startDate, setStartDate] = useState(initialDates.startDate);
  const [endDate, setEndDate] = useState(initialDates.endDate);

  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const handlePresetChange = (preset: DatePeriodPreset) => {
    setPeriodPreset(preset);
    if (preset !== 'custom') {
      const range = getDateRangeForPreset(preset);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const loadReportData = async () => {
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
  };

  useEffect(() => {
    loadReportData();
  }, [startDate, endDate]);

  const filtered = transactions.filter((t) => {
    if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      t.voucherNo.toLowerCase().includes(term) ||
      t.accountName.toLowerCase().includes(term) ||
      t.accountNo.toLowerCase().includes(term) ||
      t.description.toLowerCase().includes(term)
    );
  });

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

      {/* 2. Date Selection & Presets Bar */}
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

      {/* 3. Summary KPI Overview for Selected Period */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <div className="bg-white border border-slate-200/90 shadow-xs p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Purchases (خریداری)</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <ShoppingCart className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900 tracking-tight">
            {formatCurrency(totalPurchases)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Total inbound grain stock value</div>
        </div>

        <div className="bg-white border border-slate-200/90 shadow-xs p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Sales (فروخت)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#15803D] border border-emerald-200 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-extrabold text-[#15803D] tracking-tight">
            {formatCurrency(totalSales)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Total customer revenue invoiced</div>
        </div>

        <div className="bg-white border border-slate-200/90 shadow-xs p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Debit Inflow (آمدن)</span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-extrabold text-sky-700 tracking-tight">
            +{formatCurrency(totalDebit)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Sales revenue + customer collections</div>
        </div>

        <div className="bg-white border border-slate-200/90 shadow-xs p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Credit Outflow (خرچ)</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-extrabold text-rose-600 tracking-tight">
            -{formatCurrency(totalCredit)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Purchases + supplier payments + expenses</div>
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
        data={filtered}
        columns={columns}
        getRowId={(row) => `${row.type}-${row.id}`}
        loading={loading}
        emptyMessage="No transactions recorded for the selected period"
        emptySubMessage="Purchases, sales, customer receipts, and payments recorded in this date range will display here."
        footer={
          filtered.length > 0 ? (
            <tr>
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
