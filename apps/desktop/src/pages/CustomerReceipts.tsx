import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Receipt,
  AlertCircle,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  Calendar,
} from 'lucide-react';
import {
  CustomerReceipt,
  Party,
  Sale,
  PaymentMethod,
  formatCurrency,
  decimalToCents,
  centsToDecimal,
} from '@inventory/shared';
import { useAuth } from '../context/AuthContext';
import { formatErrorMessage } from '../utils/errors';

export const CustomerReceipts: React.FC = () => {
  const { isAdmin } = useAuth();
  const [receipts, setReceipts] = useState<CustomerReceipt[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Record Modal State
  const [showModal, setShowModal] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [unpaidSales, setUnpaidSales] = useState<Sale[]>([]);
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit Modal State (Admin Only)
  const [editingReceipt, setEditingReceipt] = useState<CustomerReceipt | null>(null);
  const [editReceiptDate, setEditReceiptDate] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [editReferenceNo, setEditReferenceNo] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Delete Modal State (Admin Only)
  const [deletingReceipt, setDeletingReceipt] = useState<CustomerReceipt | null>(null);

  const loadData = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const [rList, cList] = await Promise.all([
        window.electronAPI.listReceipts(),
        window.electronAPI.listParties({ isCustomer: true, activeOnly: true }),
      ]);
      setReceipts(rList);
      setCustomers(cList);
    } catch (err) {
      console.error('Failed to load receipts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    async function loadUnpaid() {
      if (!customerId || !window.electronAPI) {
        setUnpaidSales([]);
        return;
      }
      try {
        const allSales = await window.electronAPI.listSales({ customerId });
        const unp = allSales.filter((s: Sale) => !s.isCancelled && s.remainingAmountCents > 0);
        setUnpaidSales(unp);

        // Auto-allocate entered amount across unpaid sales
        const enteredCents = decimalToCents(amount);
        let remainingToAllocate = enteredCents;
        const newAllocs: Record<string, string> = {};

        for (const s of unp) {
          if (remainingToAllocate <= 0) break;
          const allocCents = Math.min(s.remainingAmountCents, remainingToAllocate);
          newAllocs[s.id] = centsToDecimal(allocCents).toString();
          remainingToAllocate -= allocCents;
        }
        setAllocations(newAllocs);
      } catch (err) {
        console.error('Failed to load unpaid sales:', err);
      }
    }
    loadUnpaid();
  }, [customerId, amount]);

  const handleAllocationChange = (saleId: string, val: string) => {
    setAllocations({
      ...allocations,
      [saleId]: val,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const amountCents = decimalToCents(amount);
    if (amountCents <= 0) {
      setError('Please enter a valid receipt amount');
      return;
    }

    const allocList = Object.entries(allocations)
      .map(([sId, val]) => ({
        saleId: sId,
        allocatedAmountCents: decimalToCents(val),
      }))
      .filter((a) => a.allocatedAmountCents > 0);

    const totalAllocated = allocList.reduce((acc, a) => acc + a.allocatedAmountCents, 0);
    if (totalAllocated > amountCents) {
      setError(
        `Allocated sum (${formatCurrency(totalAllocated)}) cannot exceed receipt amount (${formatCurrency(amountCents)})`
      );
      return;
    }

    setSubmitting(true);
    try {
      await window.electronAPI.recordReceipt({
        customerId,
        receiptDate,
        amountCents,
        paymentMethod,
        referenceNo: referenceNo.trim() || undefined,
        notes: notes.trim() || undefined,
        allocations: allocList.length > 0 ? allocList : undefined,
      });

      setShowModal(false);
      resetForm();
      setSuccessMsg('Customer receipt recorded successfully!');
      await loadData();
    } catch (err: any) {
      setError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = (rc: CustomerReceipt) => {
    setEditingReceipt(rc);
    setEditReceiptDate(rc.receiptDate);
    setEditPaymentMethod(rc.paymentMethod);
    setEditReferenceNo(rc.referenceNo || '');
    setEditNotes(rc.notes || '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReceipt || !window.electronAPI) return;
    setEditError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      await window.electronAPI.updateReceipt(editingReceipt.id, {
        receiptDate: editReceiptDate,
        paymentMethod: editPaymentMethod,
        referenceNo: editReferenceNo.trim() || undefined,
        notes: editNotes.trim() || undefined,
      });

      setEditingReceipt(null);
      setSuccessMsg(`Receipt ${editingReceipt.docNumber} updated successfully!`);
      await loadData();
    } catch (err: any) {
      setEditError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingReceipt || !window.electronAPI) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      await window.electronAPI.deleteReceipt(deletingReceipt.id);
      setSuccessMsg(
        `Receipt ${deletingReceipt.docNumber} deleted successfully. Linked invoice balances have been restored.`
      );
      setDeletingReceipt(null);
      await loadData();
    } catch (err: any) {
      setError(formatErrorMessage(err));
      setDeletingReceipt(null);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCustomerId('');
    setReceiptDate(new Date().toISOString().slice(0, 10));
    setAmount('');
    setReferenceNo('');
    setNotes('');
    setAllocations({});
    setError(null);
  };

  const filtered = receipts.filter((rc) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      rc.docNumber.toLowerCase().includes(term) ||
      (rc.customerName && rc.customerName.toLowerCase().includes(term)) ||
      (rc.referenceNo && rc.referenceNo.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">
              Customer Collections (Receipts)
            </h1>
            <span dir="rtl" className="font-urdu text-sm font-bold text-[#15803D]">
              (وصولی رسیدات)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">Payment collection vouchers and multi-invoice settlement</p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Record Customer Receipt</span>
        </button>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-800 shadow-sm">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-xl flex items-center justify-between text-xs text-rose-800 shadow-sm">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-600 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search */}
      <div className="bg-white border border-slate-200/80 shadow-sm p-4 rounded-xl flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt by voucher number or customer..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:bg-white"
          />
        </div>
      </div>

      {/* Receipts Table */}
      <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                <th className="py-3 px-4">Receipt No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Reference No</th>
                <th className="py-3 px-4 text-right">Amount Received</th>
                <th className="py-3 px-4 text-center">Sync</th>
                {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((rc) => (
                <tr key={rc.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{rc.docNumber}</td>
                  <td className="py-3 px-4 text-slate-700">{rc.receiptDate}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">{rc.customerName || 'Customer'}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                      {rc.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-700 font-mono font-medium">{rc.referenceNo || '-'}</td>
                  <td className="py-3 px-4 text-right font-bold text-[#15803D]">{formatCurrency(rc.amountCents)}</td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        rc.syncStatus === 'SYNCED'
                          ? 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {rc.syncStatus}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(rc)}
                          className="p-1.5 text-slate-500 hover:text-[#15803D] hover:bg-slate-100 rounded-lg transition-colors border border-transparent hover:border-slate-200"
                          title="Edit Receipt Details"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeletingReceipt(rc)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors border border-transparent hover:border-rose-200"
                          title="Delete Receipt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading receipts...' : 'No receipts recorded.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Receipt Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-2xl bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">Record Customer Receipt</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Select Customer *</label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  >
                    <option value="">-- Choose Customer --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Receipt Date *</label>
                  <input
                    type="date"
                    required
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Receipt Amount (Rs.) *</label>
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

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Reference / Check No</label>
                  <input
                    type="text"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="Ref or Check #"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
              </div>

              {unpaidSales.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white p-3 space-y-2">
                  <div className="text-slate-700 font-semibold mb-2">
                    Allocate Receipt Across Unpaid Invoices:
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {unpaidSales.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-3 text-xs bg-slate-50 p-2 rounded-lg border border-slate-200"
                      >
                        <div>
                          <div className="font-mono text-slate-800">{s.docNumber}</div>
                          <div className="text-[10px] text-slate-500">
                            Remaining: {formatCurrency(s.remainingAmountCents)}
                          </div>
                        </div>
                        <div className="w-32">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Amount"
                            value={allocations[s.id] || ''}
                            onChange={(e) => handleAllocationChange(s.id, e.target.value)}
                            className="w-full px-2 py-1 bg-slate-50 border border-slate-700 rounded text-slate-900 text-right"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white h-16 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold"
                >
                  {submitting ? 'Recording...' : 'Record Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Receipt Modal (Admin Only) */}
      {editingReceipt && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg bg-white border border-slate-200/80 shadow-2xl rounded-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-[#15803D]" />
                <h2 className="text-base font-extrabold text-slate-900">
                  Edit Receipt: {editingReceipt.docNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingReceipt(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Read-only Info Banner */}
            <div className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-500">Customer:</span>{' '}
                <span className="font-bold text-slate-900">{editingReceipt.customerName || 'Customer'}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-500">Amount Received:</span>{' '}
                <span className="font-bold text-[#15803D]">{formatCurrency(editingReceipt.amountCents)}</span>
              </div>
            </div>

            {editError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-semibold">Receipt Date *</label>
                <input
                  type="date"
                  required
                  value={editReceiptDate}
                  onChange={(e) => setEditReceiptDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">Payment Method *</label>
                <select
                  value={editPaymentMethod}
                  onChange={(e) => setEditPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                >
                  <option value={PaymentMethod.CASH}>Cash</option>
                  <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
                  <option value={PaymentMethod.CHECK}>Check</option>
                  <option value={PaymentMethod.ONLINE}>Online Payment</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">Reference / Check No</label>
                <input
                  type="text"
                  value={editReferenceNo}
                  onChange={(e) => setEditReferenceNo(e.target.value)}
                  placeholder="Check or transaction reference"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">Notes</label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Remarks or notes"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white h-16 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingReceipt(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-sm"
                >
                  {submitting ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Admin Only) */}
      {deletingReceipt && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-rose-200 shadow-2xl rounded-2xl p-6">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 mb-4">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Delete Customer Receipt</h2>
                <p className="text-xs text-rose-700 font-medium">Reversible ledger settlement</p>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-600 leading-relaxed mb-4">
              <p>
                Are you sure you want to permanently delete receipt{' '}
                <span className="font-mono font-bold text-slate-900">{deletingReceipt.docNumber}</span>?
              </p>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div>
                  Customer: <span className="font-bold text-slate-900">{deletingReceipt.customerName || 'Customer'}</span>
                </div>
                <div>
                  Amount Received:{' '}
                  <span className="font-bold text-rose-600">{formatCurrency(deletingReceipt.amountCents)}</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Deleting this receipt will automatically:
                <br />• Revert payments on any linked sales invoices back to pending
                <br />• Reverse the Cash In entry from the daily cashbook
                <br />• Restore the customer’s outstanding receivable balance
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setDeletingReceipt(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold text-xs shadow-sm"
              >
                {submitting ? 'Deleting...' : 'Yes, Delete Receipt'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
