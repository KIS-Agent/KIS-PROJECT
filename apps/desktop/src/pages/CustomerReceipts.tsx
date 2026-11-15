import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Receipt,
  AlertCircle,
  X,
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

export const CustomerReceipts: React.FC = () => {
  const [receipts, setReceipts] = useState<CustomerReceipt[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal State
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
      setError(`Allocated sum (${formatCurrency(totalAllocated)}) cannot exceed receipt amount (${formatCurrency(amountCents)})`);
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
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to record receipt');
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide">Customer Collections (Receipts)</h1>
          <p className="text-xs text-slate-400 mt-0.5">Payment collection vouchers and multi-invoice settlement</p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-950 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Record Customer Receipt</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt by voucher number or customer..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {/* Receipts Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/80 text-slate-400 font-medium">
                <th className="py-3 px-4">Receipt No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Reference No</th>
                <th className="py-3 px-4 text-right">Amount Received</th>
                <th className="py-3 px-4 text-center">Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.map((rc) => (
                <tr key={rc.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-4 font-mono font-medium text-slate-200">{rc.docNumber}</td>
                  <td className="py-3 px-4 text-slate-300">{rc.receiptDate}</td>
                  <td className="py-3 px-4 font-medium text-slate-100">{rc.customerName || 'Customer'}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                      {rc.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-400 font-mono">{rc.referenceNo || '-'}</td>
                  <td className="py-3 px-4 text-right font-medium text-emerald-400">{formatCurrency(rc.amountCents)}</td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        rc.syncStatus === 'SYNCED'
                          ? 'bg-emerald-950 text-emerald-400'
                          : 'bg-amber-950 text-amber-400'
                      }`}
                    >
                      {rc.syncStatus}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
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
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <h2 className="text-base font-bold text-white">Record Customer Receipt</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-300">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Select Customer *</label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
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
                  <label className="block text-slate-300 mb-1 font-medium">Receipt Date *</label>
                  <input
                    type="date"
                    required
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Receipt Amount (Rs.) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-right font-medium"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Payment Method *</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                  >
                    <option value={PaymentMethod.CASH}>Cash</option>
                    <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
                    <option value={PaymentMethod.CHECK}>Check</option>
                    <option value={PaymentMethod.ONLINE}>Online Payment</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Reference / Check No</label>
                  <input
                    type="text"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="Ref or Check #"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                  />
                </div>
              </div>

              {unpaidSales.length > 0 && (
                <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950 p-3 space-y-2">
                  <div className="text-slate-300 font-semibold mb-2">
                    Allocate Receipt Across Unpaid Invoices:
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {unpaidSales.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-3 text-xs bg-slate-900 p-2 rounded-lg">
                        <div>
                          <div className="font-mono text-slate-200">{s.docNumber}</div>
                          <div className="text-[10px] text-slate-500">Remaining: {formatCurrency(s.remainingAmountCents)}</div>
                        </div>
                        <div className="w-32">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Amount"
                            value={allocations[s.id] || ''}
                            onChange={(e) => handleAllocationChange(s.id, e.target.value)}
                            className="w-full px-2 py-1 bg-slate-950 border border-slate-700 rounded text-slate-100 text-right"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 h-16 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold"
                >
                  {submitting ? 'Recording...' : 'Record Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
