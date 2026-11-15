import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  CreditCard,
  AlertCircle,
  X,
  FileCheck2,
  Calendar,
} from 'lucide-react';
import {
  VendorPayment,
  Party,
  Purchase,
  PaymentMethod,
  formatCurrency,
  decimalToCents,
  centsToDecimal,
} from '@inventory/shared';

export const VendorPayments: React.FC = () => {
  const [payments, setPayments] = useState<VendorPayment[]>([]);
  const [vendors, setVendors] = useState<Party[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // New Payment Modal
  const [showModal, setShowModal] = useState(false);
  const [vendorId, setVendorId] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [unpaidPurchases, setUnpaidPurchases] = useState<Purchase[]>([]);
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const [pList, vList] = await Promise.all([
        window.electronAPI.listPayments(),
        window.electronAPI.listParties({ isVendor: true, activeOnly: true }),
      ]);
      setPayments(pList);
      setVendors(vList);
    } catch (err) {
      console.error('Failed to load payments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // When vendor is selected, load their unpaid purchases for allocation
  useEffect(() => {
    async function loadUnpaid() {
      if (!vendorId || !window.electronAPI) {
        setUnpaidPurchases([]);
        return;
      }
      try {
        const allPurchases = await window.electronAPI.listPurchases({ vendorId });
        const unp = allPurchases.filter(
          (p: Purchase) => !p.isCancelled && p.remainingAmountCents > 0
        );
        setUnpaidPurchases(unp);

        // Auto-allocate entered amount across unpaid purchases
        const enteredCents = decimalToCents(amount);
        let remainingToAllocate = enteredCents;
        const newAllocs: Record<string, string> = {};

        for (const p of unp) {
          if (remainingToAllocate <= 0) break;
          const allocCents = Math.min(p.remainingAmountCents, remainingToAllocate);
          newAllocs[p.id] = centsToDecimal(allocCents).toString();
          remainingToAllocate -= allocCents;
        }
        setAllocations(newAllocs);
      } catch (err) {
        console.error('Failed to load vendor purchases:', err);
      }
    }
    loadUnpaid();
  }, [vendorId, amount]);

  const handleAllocationChange = (purchaseId: string, val: string) => {
    setAllocations({
      ...allocations,
      [purchaseId]: val,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const amountCents = decimalToCents(amount);
    if (amountCents <= 0) {
      setError('Please enter a valid payment amount');
      return;
    }

    const allocList = Object.entries(allocations)
      .map(([pId, val]) => ({
        purchaseId: pId,
        allocatedAmountCents: decimalToCents(val),
      }))
      .filter((a) => a.allocatedAmountCents > 0);

    const totalAllocated = allocList.reduce((acc, a) => acc + a.allocatedAmountCents, 0);
    if (totalAllocated > amountCents) {
      setError(`Allocated sum (${formatCurrency(totalAllocated)}) cannot exceed payment amount (${formatCurrency(amountCents)})`);
      return;
    }

    setSubmitting(true);
    try {
      await window.electronAPI.recordPayment({
        vendorId,
        paymentDate,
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
      setError(err.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setVendorId('');
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setAmount('');
    setReferenceNo('');
    setNotes('');
    setAllocations({});
    setError(null);
  };

  const filtered = payments.filter((pm) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      pm.docNumber.toLowerCase().includes(term) ||
      (pm.vendorName && pm.vendorName.toLowerCase().includes(term)) ||
      (pm.referenceNo && pm.referenceNo.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide">Vendor Payments</h1>
          <p className="text-xs text-slate-400 mt-0.5">Disbursements, vouchers, and multi-purchase allocation</p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-sky-950 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Record Vendor Payment</span>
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
            placeholder="Search payment by voucher no, vendor, or reference..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/80 text-slate-400 font-medium">
                <th className="py-3 px-4">Payment No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Vendor</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Reference No</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.map((pm) => (
                <tr key={pm.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-4 font-mono font-medium text-slate-200">{pm.docNumber}</td>
                  <td className="py-3 px-4 text-slate-300">{pm.paymentDate}</td>
                  <td className="py-3 px-4 font-medium text-slate-100">{pm.vendorName || 'Vendor'}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                      {pm.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-400 font-mono">{pm.referenceNo || '-'}</td>
                  <td className="py-3 px-4 text-right font-medium text-emerald-400">{formatCurrency(pm.amountCents)}</td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        pm.syncStatus === 'SYNCED'
                          ? 'bg-emerald-950 text-emerald-400'
                          : 'bg-amber-950 text-amber-400'
                      }`}
                    >
                      {pm.syncStatus}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading payments...' : 'No payments recorded.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <h2 className="text-base font-bold text-white">Record Vendor Payment</h2>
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
                  <label className="block text-slate-300 mb-1 font-medium">Select Vendor *</label>
                  <select
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                  >
                    <option value="">-- Choose Vendor --</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Payment Amount (Rs.) *</label>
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

              {/* Unpaid Purchases Allocation Table */}
              {unpaidPurchases.length > 0 && (
                <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950 p-3 space-y-2">
                  <div className="text-slate-300 font-semibold mb-2">
                    Allocate Payment to Outstanding Vouchers:
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {unpaidPurchases.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-3 text-xs bg-slate-900 p-2 rounded-lg">
                        <div>
                          <div className="font-mono text-slate-200">{p.docNumber}</div>
                          <div className="text-[10px] text-slate-500">Remaining: {formatCurrency(p.remainingAmountCents)}</div>
                        </div>
                        <div className="w-32">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Amount"
                            value={allocations[p.id] || ''}
                            onChange={(e) => handleAllocationChange(p.id, e.target.value)}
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
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-semibold"
                >
                  {submitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
