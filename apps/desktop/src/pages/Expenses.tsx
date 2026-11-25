import React, { useState, useEffect } from 'react';
import {
  Plus,
  ReceiptIndianRupee,
  RotateCcw,
  AlertCircle,
  X,
  Calendar,
} from 'lucide-react';
import {
  ShopExpense,
  PaymentMethod,
  formatCurrency,
  decimalToCents,
} from '@inventory/shared';
import { formatErrorMessage } from '../utils/errors';

export const Expenses: React.FC = () => {
  const [expenses, setExpenses] = useState<ShopExpense[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; isCustom: boolean }>>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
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
    if (!selectedCategory) return true;
    return e.category === selectedCategory;
  });

  const totalExpenseCents = filtered
    .filter((e) => !e.isReversed)
    .reduce((acc, e) => acc + e.amountCents, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">Dukan (Shop) Expenses</h1>
          <p className="text-xs text-slate-500 mt-0.5">Operating disbursements, overhead bills, and expense reconciliation</p>
        </div>

        <div className="flex gap-2.5">
          <button
            onClick={() => setShowCategoryModal(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 shadow-sm rounded-xl text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Category</span>
          </button>
          <button
            onClick={() => setShowNewModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Record Shop Expense</span>
          </button>
        </div>
      </div>

      {/* Filter and Total Summary Bar */}
      <div className="bg-white border border-slate-200/80 shadow-sm p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Filter Category:</span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 text-slate-900"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Total Active Expenses:</span>
          <span className="text-base font-bold text-rose-400 font-mono">
            {formatCurrency(totalExpenseCents)}
          </span>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                <th className="py-3 px-4">Expense No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((exp) => (
                <tr key={exp.id} className={`hover:bg-slate-50/70 ${exp.isReversed ? 'opacity-50' : ''}`}>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{exp.docNumber}</td>
                  <td className="py-3 px-4 text-slate-700">{exp.expenseDate}</td>
                  <td className="py-3 px-4 font-medium text-sky-400">{exp.category}</td>
                  <td className="py-3 px-4 text-slate-800">{exp.description}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                      {exp.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-rose-600 font-mono">
                    {formatCurrency(exp.amountCents)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {exp.isReversed ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-950 text-rose-400">
                        Reversed
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]">
                        Active
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {!exp.isReversed && (
                      <button
                        onClick={() => setReversingExpense(exp)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-100 transition-colors"
                        title="Reverse / Cancel Expense"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading expenses...' : 'No expenses recorded.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Expense Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6">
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

            <form onSubmit={handleCreateExpense} className="space-y-3 text-xs">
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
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
                  <label className="block text-slate-700 mb-1 font-medium">Amount (Rs.) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white text-right font-medium"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Payment Method *</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  >
                    <option value={PaymentMethod.CASH}>Cash</option>
                    <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
                    <option value={PaymentMethod.CHECK}>Check</option>
                    <option value={PaymentMethod.ONLINE}>Online Payment</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold"
                >
                  {submitting ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Category Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">Add Custom Category</h2>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomCategory} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Category Name *</label>
                <input
                  type="text"
                  required
                  value={customCategoryName}
                  onChange={(e) => setCustomCategoryName(e.target.value)}
                  placeholder="e.g. Packaging Bags"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold"
                >
                  Add Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reversal Modal */}
      {reversingExpense && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-bold text-rose-400">Reverse Expense Entry</h2>
              <button
                type="button"
                onClick={() => setReversingExpense(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-700 mb-4">
              You are reversing <strong>{reversingExpense.docNumber}</strong> (
              {formatCurrency(reversingExpense.amountCents)}). This will create an offsetting Cashbook entry
              to restore the funds.
            </p>

            <form onSubmit={handleReverseExpense} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Reversal Reason *</label>
                <input
                  type="text"
                  required
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="e.g. Erroneous entry or refunded amount"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReversingExpense(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-semibold"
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
