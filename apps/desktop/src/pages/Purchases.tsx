import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Printer,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Calendar,
  X,
  ShoppingCart,
} from 'lucide-react';
import {
  Purchase,
  Party,
  Product,
  PaymentMethod,
  PaymentStatus,
  formatCurrency,
  formatKg,
  kgToGrams,
  decimalToCents,
  gramsToKg,
  centsToDecimal,
} from '@inventory/shared';
import { useAuth } from '../context/AuthContext';

export const Purchases: React.FC = () => {
  const { isAdmin } = useAuth();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [vendors, setVendors] = useState<Party[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal states
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);
  const [showVoucherModal, setShowVoucherModal] = useState(false);

  // Form state
  const [vendorId, setVendorId] = useState('');
  const [supplierVoucherNo, setSupplierVoucherNo] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [initialPayment, setInitialPayment] = useState<number | string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [items, setItems] = useState<Array<{ productId: string; quantityKg: string; ratePerKg: string }>>([
    { productId: '', quantityKg: '', ratePerKg: '' },
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAll = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const [pList, vList, prList] = await Promise.all([
        window.electronAPI.listPurchases(),
        window.electronAPI.listParties({ isVendor: true, activeOnly: true }),
        window.electronAPI.listProducts({ activeOnly: true }),
      ]);
      setPurchases(pList);
      setVendors(vList);
      setProducts(prList);
    } catch (err) {
      console.error('Failed to load purchases:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddItem = () => {
    setItems([...items, { productId: '', quantityKg: '', ratePerKg: '' }]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: string, value: string) => {
    const updated = [...items];
    (updated[index] as any)[field] = value;
    setItems(updated);
  };

  const calculateLineTotal = (item: { quantityKg: string; ratePerKg: string }) => {
    const q = parseFloat(item.quantityKg) || 0;
    const r = parseFloat(item.ratePerKg) || 0;
    return q * r;
  };

  const grandTotal = items.reduce((acc, itm) => acc + calculateLineTotal(itm), 0);

  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!vendorId) {
      setFormError('Please select a vendor');
      return;
    }

    const validItems = items.filter((i) => i.productId && parseFloat(i.quantityKg) > 0 && parseFloat(i.ratePerKg) > 0);
    if (validItems.length === 0) {
      setFormError('Please add at least one product with valid quantity and rate');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        purchaseDate,
        vendorId,
        supplierVoucherNo: supplierVoucherNo.trim() || undefined,
        items: validItems.map((i) => ({
          productId: i.productId,
          quantityGrams: kgToGrams(i.quantityKg),
          ratePerKgCents: decimalToCents(i.ratePerKg),
        })),
        initialPaymentCents: isAdmin && initialPayment ? decimalToCents(initialPayment) : 0,
        paymentMethod: isAdmin ? paymentMethod : undefined,
        notes: notes.trim() || undefined,
      };

      const created = await window.electronAPI.createPurchase(payload);
      setShowNewModal(false);
      resetForm();
      await loadAll();
      setSelectedPurchase(created);
      setShowVoucherModal(true);
    } catch (err: any) {
      setFormError(err.message || 'Failed to save purchase');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setVendorId('');
    setSupplierVoucherNo('');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setInitialPayment('');
    setItems([{ productId: '', quantityKg: '', ratePerKg: '' }]);
    setFormError(null);
  };

  const handleViewVoucher = async (p: Purchase) => {
    const full = await window.electronAPI.getPurchaseById(p.id);
    setSelectedPurchase(full || p);
    setShowVoucherModal(true);
  };

  const filteredPurchases = purchases.filter((p) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      p.docNumber.toLowerCase().includes(term) ||
      (p.vendorName && p.vendorName.toLowerCase().includes(term)) ||
      (p.supplierVoucherNo && p.supplierVoucherNo.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide">Purchase Management</h1>
          <p className="text-xs text-slate-400 mt-0.5">Procurement vouchers, supplier billing, and inbound stock</p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowNewModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-sky-950 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Purchase Entry</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by voucher number, supplier or supplier bill..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {/* Purchases Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/80 text-slate-400 font-medium">
                <th className="py-3 px-4">Voucher No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Vendor</th>
                <th className="py-3 px-4">Supplier Bill</th>
                <th className="py-3 px-4 text-right">Total Amount</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Remaining</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Sync</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredPurchases.map((p) => (
                <tr key={p.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-4 font-mono font-medium text-slate-200">{p.docNumber}</td>
                  <td className="py-3 px-4 text-slate-300">{p.purchaseDate}</td>
                  <td className="py-3 px-4 font-medium text-slate-100">{p.vendorName || 'Vendor'}</td>
                  <td className="py-3 px-4 text-slate-400 font-mono">{p.supplierVoucherNo || '-'}</td>
                  <td className="py-3 px-4 text-right font-medium text-white">{formatCurrency(p.totalAmountCents)}</td>
                  <td className="py-3 px-4 text-right text-emerald-400 font-medium">
                    {isAdmin ? formatCurrency(p.paidAmountCents) : '***'}
                  </td>
                  <td className="py-3 px-4 text-right text-rose-400 font-medium">
                    {isAdmin ? formatCurrency(p.remainingAmountCents) : '***'}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                      {p.paymentStatus}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        p.syncStatus === 'SYNCED'
                          ? 'bg-emerald-950 text-emerald-400'
                          : 'bg-amber-950 text-amber-400'
                      }`}
                    >
                      {p.syncStatus}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleViewVoucher(p)}
                      className="p-1.5 text-slate-400 hover:text-sky-400 rounded-lg hover:bg-slate-800 transition-colors"
                      title="Print / View Voucher"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredPurchases.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    {loading ? 'Loading purchases...' : 'No purchases found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Purchase Voucher Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-600/20 text-sky-400 flex items-center justify-center">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Create Purchase Voucher</h2>
                  <p className="text-xs text-slate-400">Record inbound goods in KG and calculate supplier liability</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-rose-950/60 border border-rose-800 rounded-xl flex items-center gap-2 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPurchase} className="space-y-5 text-xs">
              {/* Header Info */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-950 border border-slate-800/80 rounded-xl">
                <div>
                  <label className="block text-slate-300 mb-1.5 font-medium">Select Vendor *</label>
                  <select
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100"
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
                  <label className="block text-slate-300 mb-1.5 font-medium">Purchase Date *</label>
                  <input
                    type="date"
                    required
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1.5 font-medium">Supplier Bill / Voucher No</label>
                  <input
                    type="text"
                    value={supplierVoucherNo}
                    onChange={(e) => setSupplierVoucherNo(e.target.value)}
                    placeholder="e.g. INV-9842"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100"
                  />
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
                <div className="p-3 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between">
                  <span className="font-semibold text-slate-200">Purchased Items (Kilograms)</span>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="flex items-center gap-1.5 px-3 py-1 bg-sky-600/30 hover:bg-sky-600/50 text-sky-400 border border-sky-500/40 rounded-lg text-xs font-medium transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="p-3 space-y-3">
                  {items.map((item, idx) => {
                    const lineTot = calculateLineTotal(item);
                    return (
                      <div key={idx} className="flex items-center gap-3">
                        <div className="flex-1">
                          <select
                            required
                            value={item.productId}
                            onChange={(e) => handleItemChange(idx, 'productId', e.target.value)}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100"
                          >
                            <option value="">-- Select Product --</option>
                            {products.map((pr) => (
                              <option key={pr.id} value={pr.id}>
                                {pr.name} ({pr.code})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="w-32">
                          <input
                            type="number"
                            step="0.001"
                            min="0.001"
                            required
                            placeholder="Qty (KG)"
                            value={item.quantityKg}
                            onChange={(e) => handleItemChange(idx, 'quantityKg', e.target.value)}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 text-right"
                          />
                        </div>

                        <div className="w-32">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            placeholder="Rate / KG"
                            value={item.ratePerKg}
                            onChange={(e) => handleItemChange(idx, 'ratePerKg', e.target.value)}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 text-right"
                          />
                        </div>

                        <div className="w-36 text-right font-medium text-slate-200">
                          Rs. {lineTot.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          disabled={items.length <= 1}
                          className="p-2 text-slate-500 hover:text-rose-400 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 bg-slate-900/60 border-t border-slate-800 flex justify-between items-center text-sm font-bold">
                  <span className="text-slate-300">Overall Purchase Total:</span>
                  <span className="text-sky-400 text-base">
                    Rs. {grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Initial Payment (Admin Authorized) */}
              {isAdmin && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-950 border border-slate-800/80 rounded-xl">
                  <div>
                    <label className="block text-slate-300 mb-1.5 font-medium">Initial Payment Amount (Optional)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialPayment}
                      onChange={(e) => setInitialPayment(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 text-right"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1.5 font-medium">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100"
                    >
                      <option value={PaymentMethod.CASH}>Cash</option>
                      <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
                      <option value={PaymentMethod.CHECK}>Check</option>
                      <option value={PaymentMethod.ONLINE}>Online Payment</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Notes & Remarks</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details regarding shipment or quality..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 h-16 resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-semibold shadow-md shadow-sky-950 disabled:opacity-50"
                >
                  {submitting ? 'Saving Voucher...' : 'Save & Print Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Voucher Modal */}
      {showVoucherModal && selectedPurchase && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-2xl bg-white text-slate-900 rounded-2xl shadow-2xl p-8 overflow-y-auto max-h-[95vh] printable-area">
            {/* Printable Voucher Header */}
            <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
              <div>
                <h2 className="text-xl font-black uppercase tracking-wider text-slate-900">PURCHASE VOUCHER</h2>
                <div className="text-xs text-slate-600 mt-1">Enterprise Trading System</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-mono font-bold text-slate-900">{selectedPurchase.docNumber}</div>
                <div className="text-xs text-slate-600">Date: {selectedPurchase.purchaseDate}</div>
              </div>
            </div>

            {/* Vendor & Details */}
            <div className="grid grid-cols-2 gap-4 my-6 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="font-semibold text-slate-500 uppercase">Vendor / Supplier</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{selectedPurchase.vendorName}</div>
                {selectedPurchase.supplierVoucherNo && (
                  <div className="text-slate-600 mt-1">Supplier Ref: {selectedPurchase.supplierVoucherNo}</div>
                )}
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="font-semibold text-slate-500 uppercase">Payment & Status</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">Status: {selectedPurchase.paymentStatus}</div>
                <div className="text-slate-600 mt-1">Created by: {selectedPurchase.createdByUserId}</div>
              </div>
            </div>

            {/* Items Table */}
            <table className="w-full text-left text-xs my-6 border border-slate-200">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 font-bold text-slate-700">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Item Description</th>
                  <th className="py-2.5 px-3 text-right">Quantity (KG)</th>
                  <th className="py-2.5 px-3 text-right">Rate / KG</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {selectedPurchase.items?.map((itm, i) => (
                  <tr key={itm.id}>
                    <td className="py-2.5 px-3 text-slate-500">{i + 1}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{itm.productName || 'Product'}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatKg(itm.quantityGrams)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(itm.ratePerKgCents)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(itm.lineTotalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="flex justify-end my-6 text-xs">
              <div className="w-64 space-y-1.5 border-t border-slate-300 pt-3">
                <div className="flex justify-between font-bold text-sm">
                  <span>Grand Total:</span>
                  <span>{formatCurrency(selectedPurchase.totalAmountCents)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Paid Amount:</span>
                  <span>{formatCurrency(selectedPurchase.paidAmountCents)}</span>
                </div>
                <div className="flex justify-between font-bold text-rose-700">
                  <span>Remaining Payable:</span>
                  <span>{formatCurrency(selectedPurchase.remainingAmountCents)}</span>
                </div>
              </div>
            </div>

            {selectedPurchase.notes && (
              <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                <strong>Notes:</strong> {selectedPurchase.notes}
              </div>
            )}

            {/* Signature Area */}
            <div className="grid grid-cols-2 gap-8 pt-12 text-center text-xs text-slate-500">
              <div className="border-t border-slate-400 pt-2">Prepared By</div>
              <div className="border-t border-slate-400 pt-2">Authorized Signature / Vendor Stamp</div>
            </div>

            {/* Modal action bar (hidden during print) */}
            <div className="mt-8 pt-4 border-t border-slate-200 flex justify-between items-center print:hidden">
              <button
                type="button"
                onClick={() => setShowVoucherModal(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow"
              >
                <Printer className="w-4 h-4" />
                <span>Print Voucher</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
