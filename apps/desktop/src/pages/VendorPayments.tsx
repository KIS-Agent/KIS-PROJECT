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
import { formatErrorMessage } from '../utils/errors';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { PageHeader } from '../components/ui/PageHeader';
import { TableToolbar } from '../components/ui/TableToolbar';
import { StatusBadge } from '../components/ui/StatusBadge';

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
      setError(formatErrorMessage(err));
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

  const paymentColumns: ColumnDef<VendorPayment>[] = [
    {
      id: 'voucher',
      header: 'Payment Voucher',
      cell: (pm) => (
        <span className="font-mono font-bold text-slate-900 whitespace-nowrap">
          {pm.docNumber}
        </span>
      ),
      minWidth: '130px',
    },
    {
      id: 'date',
      header: 'Date',
      cell: (pm) => (
        <span className="font-mono text-slate-600 whitespace-nowrap">
          {pm.paymentDate}
        </span>
      ),
      minWidth: '95px',
    },
    {
      id: 'vendor',
      header: 'Vendor / Supplier (بیوپاری)',
      cell: (pm) => (
        <span className="font-bold text-slate-900">
          {pm.vendorName || 'Vendor'}
        </span>
      ),
      minWidth: '150px',
    },
    {
      id: 'method',
      header: 'Payment Method',
      cell: (pm) => (
        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
          {pm.paymentMethod}
        </span>
      ),
      minWidth: '120px',
    },
    {
      id: 'ref',
      header: 'Reference No',
      cell: (pm) => (
        <span className="font-mono text-slate-600">
          {pm.referenceNo || '-'}
        </span>
      ),
      minWidth: '110px',
    },
    {
      id: 'amount',
      header: 'Amount Paid (Rs.)',
      cell: (pm) => (
        <span className="font-bold text-[#15803D]">
          {formatCurrency(pm.amountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '125px',
    },
    {
      id: 'sync',
      header: 'Sync',
      cell: (pm) => <StatusBadge status={pm.syncStatus} />,
      align: 'center',
      minWidth: '95px',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Supplier Payments"
        urduSubtitle="(بیوپاری ادائیگی و واؤچر)"
        description="Payment vouchers, disbursements to suppliers, and multi-purchase settlement"
        actions={
          <button
            onClick={() => {
              resetForm();
              setShowModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Record Supplier Payment</span>
          </button>
        }
      />

      {/* Table Toolbar */}
      <TableToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search payment by voucher no, supplier name, or bank reference..."
      />

      {/* Unified DataTable */}
      <DataTable
        data={filtered}
        columns={paymentColumns}
        getRowId={(pm) => pm.id}
        loading={loading}
        emptyMessage="No supplier payments recorded"
        emptySubMessage={
          search
            ? 'No records matched your search query. Try clearing the search filter.'
            : 'Click "Record Supplier Payment" above to disburse funds against invoices.'
        }
        emptyAction={
          search ? (
            <button
              onClick={() => setSearch('')}
              className="px-3 py-1.5 text-xs text-[#15803D] font-semibold hover:underline"
            >
              Clear Search Filter
            </button>
          ) : undefined
        }
      />

      {/* Record Payment Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-2xl bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">Record Vendor Payment</h2>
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
                  <label className="block text-slate-700 mb-1 font-medium">Select Vendor *</label>
                  <select
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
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
                  <label className="block text-slate-700 mb-1 font-medium">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Payment Amount (Rs.) *</label>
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

              {/* Unpaid Purchases Allocation Table */}
              {unpaidPurchases.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white p-3 space-y-2">
                  <div className="text-slate-700 font-semibold mb-2">
                    Allocate Payment to Outstanding Vouchers:
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {unpaidPurchases.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-3 text-xs bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <div>
                          <div className="font-mono text-slate-800">{p.docNumber}</div>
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
