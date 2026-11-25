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
  PackagePlus,
  UserPlus,
  Edit3,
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
import { formatErrorMessage } from '../utils/errors';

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

  // Edit Purchase Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [editPurchaseDate, setEditPurchaseDate] = useState('');
  const [editSupplierVoucherNo, setEditSupplierVoucherNo] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editItems, setEditItems] = useState<Array<{ productId: string; quantityKg: string; ratePerKg: string }>>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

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

  // Quick Add Product Modal State
  const [showQuickProductModal, setShowQuickProductModal] = useState(false);
  const [targetItemIndex, setTargetItemIndex] = useState<number | null>(null);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCode, setNewProdCode] = useState('');
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdOpeningKg, setNewProdOpeningKg] = useState('');
  const [newProdOpeningVal, setNewProdOpeningVal] = useState('');
  const [quickProductError, setQuickProductError] = useState<string | null>(null);
  const [creatingProduct, setCreatingProduct] = useState(false);

  // Quick Add Vendor Modal State
  const [showQuickVendorModal, setShowQuickVendorModal] = useState(false);
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorCode, setNewVendorCode] = useState('');
  const [newVendorPhone, setNewVendorPhone] = useState('');
  const [newVendorAddress, setNewVendorAddress] = useState('');
  const [quickVendorError, setQuickVendorError] = useState<string | null>(null);
  const [creatingVendor, setCreatingVendor] = useState(false);

  const openQuickProductModal = (index?: number) => {
    setTargetItemIndex(index !== undefined ? index : null);
    setNewProdName('');
    setNewProdCode(`PRD-${(products.length + 1).toString().padStart(3, '0')}`);
    setNewProdSku('');
    setNewProdOpeningKg('');
    setNewProdOpeningVal('');
    setQuickProductError(null);
    setShowQuickProductModal(true);
  };

  const handleCreateQuickProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickProductError(null);
    setCreatingProduct(true);

    try {
      if (!window.electronAPI) throw new Error('Desktop bridge not connected');
      const created = await window.electronAPI.createProduct({
        code: newProdCode.trim() || `PRD-${Date.now().toString().slice(-4)}`,
        name: newProdName.trim(),
        sku: newProdSku.trim() || undefined,
        unit: 'KG',
        openingQuantityGrams: newProdOpeningKg ? kgToGrams(newProdOpeningKg) : 0,
        openingValueCents: newProdOpeningVal ? decimalToCents(newProdOpeningVal) : 0,
        active: true,
      });

      const updatedProducts = await window.electronAPI.listProducts({ activeOnly: true });
      setProducts(updatedProducts);

      if (targetItemIndex !== null && targetItemIndex >= 0 && targetItemIndex < items.length) {
        handleItemChange(targetItemIndex, 'productId', created.id);
      } else {
        const emptyIdx = items.findIndex((it) => !it.productId);
        if (emptyIdx !== -1) {
          handleItemChange(emptyIdx, 'productId', created.id);
        } else {
          setItems([...items, { productId: created.id, quantityKg: '', ratePerKg: '' }]);
        }
      }

      setShowQuickProductModal(false);
    } catch (err: any) {
      setQuickProductError(formatErrorMessage(err));
    } finally {
      setCreatingProduct(false);
    }
  };

  const openQuickVendorModal = () => {
    setNewVendorName('');
    setNewVendorCode(`VND-${(vendors.length + 1).toString().padStart(3, '0')}`);
    setNewVendorPhone('');
    setNewVendorAddress('');
    setQuickVendorError(null);
    setShowQuickVendorModal(true);
  };

  const handleCreateQuickVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickVendorError(null);
    setCreatingVendor(true);

    try {
      if (!window.electronAPI) throw new Error('Desktop bridge not connected');
      const created = await window.electronAPI.createParty({
        code: newVendorCode.trim() || `VND-${Date.now().toString().slice(-4)}`,
        name: newVendorName.trim(),
        phone: newVendorPhone.trim() || undefined,
        address: newVendorAddress.trim() || undefined,
        isVendor: true,
        isCustomer: false,
        openingReceivableCents: 0,
        openingPayableCents: 0,
        active: true,
      });

      const updatedVendors = await window.electronAPI.listParties({ isVendor: true, activeOnly: true });
      setVendors(updatedVendors);
      setVendorId(created.id);
      setShowQuickVendorModal(false);
    } catch (err: any) {
      setQuickVendorError(formatErrorMessage(err));
    } finally {
      setCreatingVendor(false);
    }
  };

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
      setFormError(formatErrorMessage(err));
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

  const handleOpenEditModal = async (p: Purchase) => {
    try {
      const full = await window.electronAPI.getPurchaseById(p.id);
      const purchaseToEdit = full || p;
      setEditingPurchase(purchaseToEdit);
      setEditPurchaseDate(purchaseToEdit.purchaseDate);
      setEditSupplierVoucherNo(purchaseToEdit.supplierVoucherNo || '');
      setEditNotes(purchaseToEdit.notes || '');
      setEditReason('');
      setEditError(null);

      if (purchaseToEdit.items && purchaseToEdit.items.length > 0) {
        setEditItems(
          purchaseToEdit.items.map((i: any) => ({
            productId: i.productId,
            quantityKg: gramsToKg(i.quantityGrams).toString(),
            ratePerKg: centsToDecimal(i.ratePerKgCents).toString(),
          }))
        );
      } else {
        setEditItems([{ productId: '', quantityKg: '', ratePerKg: '' }]);
      }

      setShowEditModal(true);
    } catch (err: any) {
      alert('Failed to load purchase details for editing: ' + err.message);
    }
  };

  const handleEditItemChange = (index: number, field: string, value: string) => {
    const updated = [...editItems];
    updated[index] = { ...updated[index], [field]: value };
    setEditItems(updated);
  };

  const handleAddEditItem = () => {
    setEditItems([...editItems, { productId: '', quantityKg: '', ratePerKg: '' }]);
  };

  const handleRemoveEditItem = (index: number) => {
    if (editItems.length === 1) return;
    setEditItems(editItems.filter((_, idx) => idx !== index));
  };

  const calculateEditTotals = () => {
    let totalCents = 0;
    for (const it of editItems) {
      const q = parseFloat(it.quantityKg) || 0;
      const r = parseFloat(it.ratePerKg) || 0;
      if (q > 0 && r >= 0) {
        totalCents += Math.round(q * r * 100);
      }
    }
    const paidCents = editingPurchase ? editingPurchase.paidAmountCents : 0;
    const remainingCents = Math.max(0, totalCents - paidCents);
    return { totalCents, paidCents, remainingCents };
  };

  const handleSaveEditPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPurchase) return;
    setEditError(null);

    const validItems = editItems.filter(
      (it) => it.productId && parseFloat(it.quantityKg) > 0 && parseFloat(it.ratePerKg) >= 0
    );

    if (validItems.length === 0) {
      setEditError('Please add at least one valid item with product, quantity, and rate.');
      return;
    }

    setSavingEdit(true);
    try {
      const payload = {
        purchaseDate: editPurchaseDate,
        supplierVoucherNo: editSupplierVoucherNo.trim() || undefined,
        notes: editNotes.trim() || undefined,
        reason: editReason.trim() || 'Staff purchase revision',
        items: validItems.map((i) => ({
          productId: i.productId,
          quantityGrams: kgToGrams(i.quantityKg),
          ratePerKgCents: decimalToCents(i.ratePerKg),
        })),
      };

      await window.electronAPI.updatePurchase(editingPurchase.id, payload);
      setShowEditModal(false);
      await loadAll();
    } catch (err: any) {
      setEditError(formatErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">Purchase Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">Procurement vouchers, supplier billing, and inbound stock</p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowNewModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Purchase Entry</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-200/80 shadow-sm p-4 rounded-xl flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by voucher number, supplier or supplier bill..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:bg-white"
          />
        </div>
      </div>

      {/* Purchases Table */}
      <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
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
            <tbody className="divide-y divide-slate-100">
              {filteredPurchases.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.docNumber}</td>
                  <td className="py-3 px-4 text-slate-700">{p.purchaseDate}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">{p.vendorName || 'Vendor'}</td>
                  <td className="py-3 px-4 text-slate-700 font-mono font-medium">{p.supplierVoucherNo || '-'}</td>
                  <td className="py-3 px-4 text-right font-bold text-slate-900">{formatCurrency(p.totalAmountCents)}</td>
                  <td className="py-3 px-4 text-right text-[#15803D] font-bold">
                    {formatCurrency(p.paidAmountCents)}
                  </td>
                  <td className="py-3 px-4 text-right text-rose-600 font-bold">
                    {formatCurrency(p.remainingAmountCents)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                      {p.paymentStatus}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        p.syncStatus === 'SYNCED'
                          ? 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {p.syncStatus}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => handleOpenEditModal(p)}
                        className="p-1.5 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-100 transition-colors"
                        title="Edit Purchase (تبدیل کریں)"
                        disabled={p.isCancelled}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleViewVoucher(p)}
                        className="p-1.5 text-slate-400 hover:text-[#15803D] rounded-lg hover:bg-slate-100 transition-colors"
                        title="Print / View Voucher"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </div>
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-600/20 text-sky-400 flex items-center justify-center">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Create Purchase Voucher</h2>
                  <p className="text-xs text-slate-500">Record inbound goods in KG and calculate supplier liability</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPurchase} className="space-y-5 text-xs">
              {/* Header Info */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-slate-700 font-medium">Select Vendor *</label>
                    <button
                      type="button"
                      onClick={openQuickVendorModal}
                      className="text-sky-400 hover:text-sky-300 flex items-center gap-1 font-medium hover:underline text-[11px]"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>+ Add Vendor</span>
                    </button>
                  </div>
                  <select
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900"
                  >
                    <option value="">
                      {vendors.length === 0 ? '-- No Vendors Yet (Click "+ Add Vendor") --' : '-- Choose Vendor --'}
                    </option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1.5 font-medium">Purchase Date *</label>
                  <input
                    type="date"
                    required
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1.5 font-medium">Supplier Bill / Voucher No</label>
                  <input
                    type="text"
                    value={supplierVoucherNo}
                    onChange={(e) => setSupplierVoucherNo(e.target.value)}
                    placeholder="e.g. INV-9842"
                    className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900"
                  />
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-semibold text-slate-800">Purchased Items (Kilograms)</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openQuickProductModal()}
                      className="flex items-center gap-1.5 px-3 py-1 bg-sky-600/30 hover:bg-sky-600/50 text-sky-400 border border-sky-500/40 rounded-lg text-xs font-medium transition-colors"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      <span>+ Add Product</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="flex items-center gap-1.5 px-3 py-1 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-400 border border-emerald-500/40 rounded-lg text-xs font-medium transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Item</span>
                    </button>
                  </div>
                </div>

                <div className="p-3 space-y-3">
                  {products.length === 0 && (
                    <div className="p-3.5 bg-sky-950/40 border border-sky-800/60 rounded-xl flex items-center justify-between text-xs text-sky-300">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-sky-400" />
                        <span>No products registered yet. Click <strong>+ Add Product</strong> to register your commodities/products.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openQuickProductModal()}
                        className="px-3 py-1 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-medium shadow shrink-0"
                      >
                        + Add Product
                      </button>
                    </div>
                  )}

                  {items.map((item, idx) => {
                    const lineTot = calculateLineTotal(item);
                    return (
                      <div key={idx} className="flex items-center gap-2.5">
                        <div className="flex-1 flex items-center gap-1.5">
                          <select
                            required
                            value={item.productId}
                            onChange={(e) => handleItemChange(idx, 'productId', e.target.value)}
                            className="flex-1 px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900"
                          >
                            <option value="">
                              {products.length === 0 ? '-- No Products (Click "+") --' : '-- Select Product --'}
                            </option>
                            {products.map((pr) => (
                              <option key={pr.id} value={pr.id}>
                                {pr.name} ({pr.code}){pr.sku ? ` • ${pr.sku}` : ''}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => openQuickProductModal(idx)}
                            title="Create new product"
                            className="p-2 bg-sky-600/20 hover:bg-sky-600/40 text-sky-400 border border-sky-500/30 rounded-lg transition-colors shrink-0"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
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
                            className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900 text-right"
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
                            className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900 text-right"
                          />
                        </div>

                        <div className="w-36 text-right font-medium text-slate-800">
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

                <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-sm font-bold">
                  <span className="text-slate-700">Overall Purchase Total:</span>
                  <span className="text-sky-400 text-base">
                    Rs. {grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Initial Payment (Admin Authorized) */}
              {isAdmin && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <label className="block text-slate-700 mb-1.5 font-medium">Initial Payment Amount (Optional)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialPayment}
                      onChange={(e) => setInitialPayment(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900 text-right"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 mb-1.5 font-medium">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900"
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
                <label className="block text-slate-700 mb-1 font-medium">Notes & Remarks</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details regarding shipment or quality..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white h-16 resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl font-semibold shadow-md shadow-sky-950 disabled:opacity-50"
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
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
                <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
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
                className="flex items-center gap-2 px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-white rounded-lg text-xs font-semibold shadow"
              >
                <Printer className="w-4 h-4" />
                <span>Print Voucher</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Purchase Modal */}
      {showEditModal && editingPurchase && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-600/20 text-amber-400 flex items-center justify-center">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-slate-900">Edit Purchase Invoice</h2>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300 font-bold">
                      {editingPurchase.docNumber}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Vendor: <strong className="text-slate-800">{editingPurchase.vendorName || 'Unknown Vendor'}</strong>
                    {' '}• All edits are automatically logged in the immutable Audit Ledger
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEditPurchase} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Purchase Date *</label>
                  <input
                    type="date"
                    required
                    value={editPurchaseDate}
                    onChange={(e) => setEditPurchaseDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Supplier Bill / Voucher No</label>
                  <input
                    type="text"
                    value={editSupplierVoucherNo}
                    onChange={(e) => setEditSupplierVoucherNo(e.target.value)}
                    placeholder="e.g. BILL-9921"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              </div>

              {/* Items Section */}
              <div className="border border-slate-200 bg-slate-50 rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <div className="font-semibold text-slate-800">Purchase Items (Commodity in KG)</div>
                  <button
                    type="button"
                    onClick={handleAddEditItem}
                    className="flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                {editItems.map((item, idx) => {
                  const qty = parseFloat(item.quantityKg) || 0;
                  const rate = parseFloat(item.ratePerKg) || 0;
                  const lineTotal = qty * rate;

                  return (
                    <div key={idx} className="flex items-center gap-2.5">
                      <div className="flex-1 min-w-[160px]">
                        <select
                          required
                          value={item.productId}
                          onChange={(e) => handleEditItemChange(idx, 'productId', e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white focus:outline-none focus:border-amber-500"
                        >
                          <option value="">-- Select Product --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.code})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="w-28">
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          required
                          placeholder="Qty (KG)"
                          value={item.quantityKg}
                          onChange={(e) => handleEditItemChange(idx, 'quantityKg', e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white focus:outline-none focus:border-amber-500 font-mono"
                        />
                      </div>

                      <div className="w-28">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          placeholder="Rate / KG"
                          value={item.ratePerKg}
                          onChange={(e) => handleEditItemChange(idx, 'ratePerKg', e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white focus:outline-none focus:border-amber-500 font-mono"
                        />
                      </div>

                      <div className="w-28 text-right font-mono font-medium text-slate-800">
                        Rs. {lineTotal.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveEditItem(idx)}
                        disabled={editItems.length === 1}
                        className="p-1.5 text-slate-500 hover:text-rose-400 disabled:opacity-30 disabled:hover:text-slate-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Reason for Edit */}
              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  Reason for Edit / Note for Audit Log *
                </label>
                <input
                  type="text"
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. Price agreed at Rs. 5 instead of Rs. 10 with vendor"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Voucher Notes</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Additional remarks..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white placeholder-slate-500 focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              {/* Financial Calculation Summary */}
              {(() => {
                const totals = calculateEditTotals();
                return (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-[11px] text-slate-400">Paid Amount (Preserved)</div>
                      <div className="text-sm font-bold text-emerald-400">{formatCurrency(totals.paidCents)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">New Total Invoice Amount</div>
                      <div className="text-base font-bold text-amber-400">{formatCurrency(totals.totalCents)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">New Remaining Balance</div>
                      <div className="text-base font-bold text-rose-400">{formatCurrency(totals.remainingCents)}</div>
                    </div>
                  </div>
                );
              })()}

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex items-center gap-2 px-5 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-xl shadow-lg shadow-amber-950 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 text-slate-950" />
                  <span>{savingEdit ? 'Saving & Logging...' : 'Save Changes & Log Audit'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Product Modal */}
      {showQuickProductModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2 text-sky-400 font-bold text-sm">
                <PackagePlus className="w-5 h-5" />
                <span>Add New Product</span>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickProductModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {quickProductError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{quickProductError}</span>
              </div>
            )}

            <form onSubmit={handleCreateQuickProduct} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Product Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="e.g. Basmati Rice Super, Sugar Grade-A"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Product Code *</label>
                  <input
                    type="text"
                    required
                    value={newProdCode}
                    onChange={(e) => setNewProdCode(e.target.value)}
                    placeholder="PRD-001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Category / SKU</label>
                  <input
                    type="text"
                    value={newProdSku}
                    onChange={(e) => setNewProdSku(e.target.value)}
                    placeholder="e.g. Grains, Spices, Oil"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white placeholder-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Opening Stock (KG)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={newProdOpeningKg}
                    onChange={(e) => setNewProdOpeningKg(e.target.value)}
                    placeholder="0.000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Opening Cost / Val (Rs.)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newProdOpeningVal}
                    onChange={(e) => setNewProdOpeningVal(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickProductModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingProduct}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-medium shadow-md shadow-sky-950"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span>{creatingProduct ? 'Saving...' : 'Save Product'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Vendor Modal */}
      {showQuickVendorModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2 text-sky-400 font-bold text-sm">
                <UserPlus className="w-5 h-5" />
                <span>Add New Vendor</span>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickVendorModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {quickVendorError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{quickVendorError}</span>
              </div>
            )}

            <form onSubmit={handleCreateQuickVendor} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Vendor / Supplier Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newVendorName}
                  onChange={(e) => setNewVendorName(e.target.value)}
                  placeholder="e.g. Madina Rice Mills, Punjab Traders"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Vendor Code *</label>
                  <input
                    type="text"
                    required
                    value={newVendorCode}
                    onChange={(e) => setNewVendorCode(e.target.value)}
                    placeholder="VND-001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Phone Number</label>
                  <input
                    type="text"
                    value={newVendorPhone}
                    onChange={(e) => setNewVendorPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Address / Market Location</label>
                <input
                  type="text"
                  value={newVendorAddress}
                  onChange={(e) => setNewVendorAddress(e.target.value)}
                  placeholder="e.g. Grain Market, Sargodha Road"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickVendorModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingVendor}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-medium shadow-md shadow-sky-950"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{creatingVendor ? 'Saving...' : 'Save Vendor'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
