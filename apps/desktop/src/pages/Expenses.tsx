import React, { useState, useEffect } from 'react';
import {
  Plus,
  RotateCcw,
  X,
  Filter,
} from 'lucide-react';
import {
  ShopExpense,
  PaymentMethod,
  formatCurrency,
  decimalToCents,
} from '@inventory/shared';
import { PageHeader } from '../components/ui/PageHeader';
import { TableToolbar } from '../components/ui/TableToolbar';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { MiddleTruncate } from '../components/ui/MiddleTruncate';
import { formatErrorMessage } from '../utils/errors';

export const Expenses: React.FC = () => {
  const [expenses, setExpenses] = useState<ShopExpense[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; isCustom: boolean }>>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [showNewModal, setShowNewModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [reversingExpense, setReversingExpense] = useState<ShopExpense | null>(null);

  // Form State
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [formError, setFormError] = useState<string | null>(null);

  // Custom Category Form
  const [customCategoryName, setCustomCategoryName] = useState('');

  // Reversal Form
  const [reversalReason, setReversalReason] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const [expList, catList] = await Promise.all([
        window.electronAPI.listExpenses({ includeReversed: true }),
        window.electronAPI.listCategories(),
      ]);
      setExpenses(expList);
      setCategories(catList);
      if (catList.length > 0 && !category) {
        setCategory(catList[0].name);
      }
    } catch (err) {
      console.error('Failed to load expenses:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const amountCents = decimalToCents(amount);
    if (amountCents <= 0) {
      setFormError('Please enter a valid amount');
      return;
    }

    setSubmitting(true);
    try {
      await window.electronAPI.createExpense({
        expenseDate,
        category,
        description: description.trim(),
        amountCents,
        paymentMethod,
      });

      setShowNewModal(false);
      setDescription('');
      setAmount('');
      await loadData();
    } catch (err: any) {
      setFormError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCustomCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCategoryName.trim()) return;

    try {
      await window.electronAPI.addCategory(customCategoryName.trim());
      setShowCategoryModal(false);
      setCustomCategoryName('');
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to add category');
    }
  };

  const handleReverseExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingExpense || !reversalReason.trim()) return;

    setSubmitting(true);
    try {
      await window.electronAPI.reverseExpense(reversingExpense.id, reversalReason.trim());
      setReversingExpense(null);
      setReversalReason('');
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to reverse expense');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = expenses.filter((e) => {
    if (selectedCategory && e.category !== selectedCategory) return false;
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      e.docNumber.toLowerCase().includes(term) ||
      e.category.toLowerCase().includes(term) ||
      e.description.toLowerCase().includes(term)
    );
  });

  const totalExpenseCents = filtered
    .filter((e) => !e.isReversed)
    .reduce((acc, e) => acc + e.amountCents, 0);

  const columns: ColumnDef<ShopExpense>[] = [
    {
      id: 'docNumber',
      header: 'Expense No',
      minWidth: '120px',
      cell: (row) => (
        <span className="font-mono font-bold text-slate-900">{row.docNumber}</span>
      ),
    },
    {
      id: 'expenseDate',
      header: 'Date',
      minWidth: '95px',
      cell: (row) => <span className="font-medium text-slate-700">{row.expenseDate}</span>,
    },
    {
      id: 'category',
      header: 'Category',
      minWidth: '130px',
      cell: (row) => (
        <span className="font-medium text-sky-700">{row.category}</span>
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
      id: 'paymentMethod',
      header: 'Method',
      minWidth: '100px',
      cell: (row) => (
        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
          {row.paymentMethod}
        </span>
      ),
    },
    {
      id: 'amountCents',
      header: 'Amount',
      align: 'right',
      isNumeric: true,
      minWidth: '110px',
      cell: (row) => (
        <span className="font-bold text-rose-600">
          {formatCurrency(row.amountCents)}
        </span>
      ),
    },
    {
      id: 'isReversed',
      header: 'Status',
      align: 'center',
      minWidth: '90px',
      cell: (row) => (
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
            row.isReversed
              ? 'bg-rose-50 text-rose-700 border border-rose-200'
              : 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
          }`}
        >
          {row.isReversed ? 'Reversed' : 'Active'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      align: 'right',
      stickyRight: true,
      minWidth: '80px',
      cell: (row) =>
        !row.isReversed ? (
          <button
            onClick={() => setReversingExpense(row)}
            className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition-colors"
            title="Reverse / Cancel Expense"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <PageHeader
        title="Dukan (Shop) Expenses"
        urduTitle="(دکان کے اخراجات)"
        description="Operating disbursements, overhead bills, utilities, and daily shop expense reconciliation"
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCategoryModal(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 shadow-xs rounded-xl text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Category</span>
            </button>
            <button
              onClick={() => setShowNewModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Record Shop Expense</span>
            </button>
          </div>
        }
      />

      {/* Filter and Metric Bar */}
      <TableToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search expense no, category, or description..."
        totalCount={expenses.length}
        filteredCount={filtered.length}
        filters={
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-emerald-600 shadow-xs"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        }
        actions={
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Active Total:</span>
            <span className="text-sm font-extrabold text-rose-600 font-mono">
              {formatCurrency(totalExpenseCents)}
            </span>
          </div>
        }
      />

      {/* Expenses Table */}
      <DataTable<ShopExpense>
        data={filtered}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
        emptyMessage="No expenses recorded"
        emptySubMessage="Recorded shop disbursements and operational costs will display here."
      />

      {/* Record Expense Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200/80 rounded-2xl shadow-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">Record Shop Expense</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateExpense} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Expense Date *</label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Category *</label>
                <select
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-medium"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Description *</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Monthly Electricity Bill or Staff Lunch"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Amount (PKR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Payment Mode</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  >
                    <option value={PaymentMethod.CASH}>Cash (نقد)</option>
                    <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer (بینک)</option>
                    <option value={PaymentMethod.CHECK}>Cheque (چیک)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-xs transition-colors"
                >
                  {submitting ? 'Recording...' : 'Record Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Category Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm bg-white border border-slate-200/80 rounded-2xl shadow-xl p-6 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">Add New Category</h2>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomCategory} className="space-y-3.5">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Category Name *</label>
                <input
                  type="text"
                  required
                  value={customCategoryName}
                  onChange={(e) => setCustomCategoryName(e.target.value)}
                  placeholder="e.g. Weighbridge Fee or Generator Fuel"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-xs transition-colors"
                >
                  Add Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reverse Expense Modal */}
      {reversingExpense && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm bg-white border border-slate-200/80 rounded-2xl shadow-xl p-6 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">
                Reverse Expense: {reversingExpense.docNumber}
              </h2>
              <button
                type="button"
                onClick={() => setReversingExpense(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-slate-600 mb-3 leading-relaxed">
              Reversing will credit back {formatCurrency(reversingExpense.amountCents)} to the cashbook ledger and mark this expense as cancelled.
            </p>

            <form onSubmit={handleReverseExpense} className="space-y-3.5">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Reversal Reason *</label>
                <textarea
                  required
                  rows={2}
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="e.g. Duplicate entry, incorrect amount recorded..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReversingExpense(null)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold shadow-xs transition-colors"
                >
                  {submitting ? 'Reversing...' : 'Confirm Reversal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
