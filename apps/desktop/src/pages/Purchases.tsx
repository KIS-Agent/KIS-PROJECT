import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { PageHeader } from '../components/ui/PageHeader';
import { TableToolbar } from '../components/ui/TableToolbar';
import { StatusBadge } from '../components/ui/StatusBadge';

export const Purchases: React.FC = () => {
  const { isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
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

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      resetForm();
      setShowNewModal(true);
    }
  }, [searchParams]);

  const handleCloseNewModal = () => {
    setShowNewModal(false);
    if (searchParams.get('action') === 'new') {
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  };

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
        initialPaymentCents: initialPayment ? decimalToCents(initialPayment) : 0,
        paymentMethod,
        notes: notes.trim() || undefined,
      };

      const created = await window.electronAPI.createPurchase(payload);
      handleCloseNewModal();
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

  const purchaseColumns: ColumnDef<Purchase>[] = [
    {
      id: 'voucher',
      header: 'Voucher No',
      cell: (p) => (
        <span className="font-mono font-bold text-slate-900 whitespace-nowrap">
          {p.docNumber}
        </span>
      ),
      minWidth: '125px',
    },
    {
      id: 'date',
      header: 'Date',
      cell: (p) => (
        <span className="font-mono text-slate-600 whitespace-nowrap">
          {p.purchaseDate}
        </span>
      ),
      minWidth: '95px',
    },
    {
      id: 'vendor',
      header: 'Vendor / Supplier (بیوپاری)',
      cell: (p) => (
        <span className="font-bold text-slate-900">
          {p.vendorName || 'Vendor'}
        </span>
      ),
      minWidth: '140px',
    },
    {
      id: 'supplierBill',
      header: 'Supplier Bill',
      cell: (p) => (
        <span className="font-mono text-slate-600">
          {p.supplierVoucherNo || '-'}
        </span>
      ),
      minWidth: '110px',
    },
    {
      id: 'total',
      header: 'Total (Rs.)',
      cell: (p) => (
        <span className="font-bold text-slate-900">
          {formatCurrency(p.totalAmountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '115px',
    },
    {
      id: 'paid',
      header: 'Paid (Rs.)',
      cell: (p) => (
        <span className="font-bold text-[#15803D]">
          {formatCurrency(p.paidAmountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '110px',
    },
    {
      id: 'remaining',
      header: 'Remaining (Rs.)',
      cell: (p) => (
        <span className="font-bold text-rose-600">
          {formatCurrency(p.remainingAmountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '115px',
    },
    {
      id: 'status',
      header: 'Payment Status',
      cell: (p) => <StatusBadge status={p.paymentStatus} />,
      align: 'center',
      minWidth: '110px',
    },
    ...(isAdmin
      ? [
          {
            id: 'sync',
            header: 'Sync',
            cell: (p: Purchase) => <StatusBadge status={p.syncStatus} />,
            align: 'center' as const,
            minWidth: '95px',
          },
        ]
      : []),
    {
      id: 'actions',
      header: 'Actions',
      cell: (p) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => handleOpenEditModal(p)}
            className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
            title="Edit Purchase (تبدیل کریں)"
            disabled={p.isCancelled}
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleViewVoucher(p)}
            className="p-1.5 text-slate-400 hover:text-[#15803D] hover:bg-emerald-50 rounded-lg transition-colors"
            title="Print / View Voucher"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      ),
      align: 'right',
      minWidth: '90px',
      stickyRight: true,
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Purchase Management"
        urduSubtitle="(خریداری و بیوپاری بل)"
        description="Procurement vouchers, supplier billing, and inbound stock"
        actions={
          <button
            onClick={() => {
              resetForm();
              setShowNewModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Purchase Entry</span>
          </button>
        }
      />

      {/* Toolbar with integrated search */}
      <TableToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by voucher number, supplier, or supplier bill..."
      />

      {/* Unified DataTable */}
      <DataTable
        data={filteredPurchases}
        columns={purchaseColumns}
        getRowId={(p) => p.id}
        loading={loading}
        emptyMessage="No purchases found"
        emptySubMessage={
          search
            ? 'No records matched your search term. Try clearing the search filter.'
            : 'No purchase vouchers have been recorded yet. Click "New Purchase Entry" to begin.'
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

      {/* New Purchase Voucher Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* 1. Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-100 border border-emerald-200 text-[#15803D] flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base font-extrabold text-slate-900">Create Purchase Voucher</h2>
                    <span dir="rtl" lang="ur" className="font-urdu text-sm font-bold text-[#15803D]">
                      نیا بل خریداری
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Record inbound goods in KG and calculate supplier liability
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseNewModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPurchase} className="flex flex-col flex-1 min-h-0 text-xs">
              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                {formError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* 2. Top Vendor Section */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-slate-700 font-semibold">
                        Select Vendor <span dir="rtl" className="font-urdu">(بیوپاری)</span> *
                      </label>
                      <button
                        type="button"
                        onClick={openQuickVendorModal}
                        className="text-[#15803D] hover:text-[#166534] flex items-center gap-1 font-semibold hover:underline text-[11px]"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>+ Add Vendor</span>
                      </button>
                    </div>
                    <select
                      required
                      value={vendorId}
                      onChange={(e) => setVendorId(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                    >
                      <option value="">
                        {vendors.length === 0
                          ? '-- No Vendors Yet (Click "+ Add Vendor") --'
                          : '-- Choose Vendor --'}
                      </option>
                      {vendors.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 mb-1.5 font-semibold">Purchase Date *</label>
                    <input
                      type="date"
                      required
                      value={purchaseDate}
                      onChange={(e) => setPurchaseDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 mb-1.5 font-semibold">
                      Supplier Bill / Voucher No
                    </label>
                    <input
                      type="text"
                      value={supplierVoucherNo}
                      onChange={(e) => setSupplierVoucherNo(e.target.value)}
                      placeholder="e.g. INV-9842"
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                </div>

                {/* 3. Line Items Section */}
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-slate-800">Purchased Items (Kilograms)</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openQuickProductModal()}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-xs font-semibold transition-colors"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        <span>+ Add Product</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddItem}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Add Item Row</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                    {products.length === 0 && (
                      <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl flex items-center justify-between text-xs text-sky-800">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-sky-600" />
                          <span>
                            No products registered yet. Click <strong>+ Add Product</strong> to register your commodities/products.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openQuickProductModal()}
                          className="px-3 py-1 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-medium shadow-xs shrink-0"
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
                              className="flex-1 px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                            >
                              <option value="">
                                {products.length === 0
                                  ? '-- No Products (Click "+") --'
                                  : '-- Select Commodity / Product --'}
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
                              className="p-2 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg transition-colors shrink-0"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="w-28">
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              required
                              placeholder="Qty 0.00 KG"
                              value={item.quantityKg}
                              onChange={(e) => handleItemChange(idx, 'quantityKg', e.target.value)}
                              className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 text-right font-mono focus:outline-none focus:border-[#15803D]"
                            />
                          </div>

                          <div className="w-28">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              required
                              placeholder="Rate / KG Rs."
                              value={item.ratePerKg}
                              onChange={(e) => handleItemChange(idx, 'ratePerKg', e.target.value)}
                              className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 text-right font-mono focus:outline-none focus:border-[#15803D]"
                            />
                          </div>

                          <div className="w-32 text-right font-mono font-bold text-[#15803D] whitespace-nowrap">
                            Rs. {lineTot.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            disabled={items.length <= 1}
                            className="p-2 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 transition-colors"
                            title="Delete Row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Initial Payment (Admin & Staff) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <label className="block text-slate-700 mb-1.5 font-semibold">
                      Initial Payment Amount (Optional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialPayment}
                      onChange={(e) => setInitialPayment(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 text-right font-mono focus:outline-none focus:border-[#15803D]"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 mb-1.5 font-semibold">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                    >
                      <option value={PaymentMethod.CASH}>Cash (نقد)</option>
                      <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer (بینک)</option>
                      <option value={PaymentMethod.CHECK}>Cheque (چیک)</option>
                      <option value={PaymentMethod.ONLINE}>Online Payment</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-semibold">Notes & Remarks</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional details regarding shipment or quality..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D] focus:bg-white h-14 resize-none"
                  />
                </div>
              </div>

              {/* 5. Dark Slate Summary Footer */}
              <div className="bg-slate-900 px-6 py-3.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4 shrink-0">
                <div className="flex flex-wrap items-center gap-5 text-xs">
                  <div className="text-slate-300">
                    <span className="text-slate-400">Subtotal:</span>{' '}
                    <span className="font-mono font-bold text-white">
                      Rs. {grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="text-slate-300">
                    <span className="text-slate-400">Paid:</span>{' '}
                    <span className="font-mono font-bold text-emerald-300">
                      Rs. {(parseFloat(String(initialPayment)) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="text-sm">
                    <span className="text-slate-300 font-semibold">Remaining:</span>{' '}
                    <span className="font-mono font-extrabold text-emerald-400">
                      Rs. {Math.max(0, grandTotal - (parseFloat(String(initialPayment)) || 0)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCloseNewModal}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 rounded-xl font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl font-bold shadow-md disabled:opacity-50 transition-colors"
                  >
                    {submitting ? 'Saving Voucher...' : '+ Save & Issue Voucher'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Voucher Modal */}
      {showVoucherModal && selectedPurchase && (
        <div
          onClick={() => setShowVoucherModal(false)}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white text-slate-900 rounded-2xl shadow-2xl p-5 sm:p-6 overflow-y-auto max-h-[90vh] printable-area"
          >
            {/* Printable Voucher Header */}
            <div className="border-b-2 border-slate-900 pb-3 flex justify-between items-start gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white border border-emerald-200 p-1 shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
                  <img src="./logo.jpg" alt="Khalid Irshad Logo" className="w-full h-full object-contain" />
                </div>
                <div>
                  <div dir="rtl" lang="ur" className="font-urdu text-lg font-bold text-[#14532D] leading-[1.7]">
                    خالد ارشاد کمیشن ایجنٹس
                  </div>
                  <div className="text-[11px] font-extrabold text-[#9A5B13] tracking-wide uppercase">
                    Khalid Irshad Commission Agents
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">
                    Ghalla Mandi • Agricultural Commodities & Commission Shop
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="inline-block px-2.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-extrabold uppercase tracking-wider mb-1">
                  PURCHASE VOUCHER
                </div>
                <div className="text-sm font-mono font-bold text-slate-900">{selectedPurchase.docNumber}</div>
                <div className="text-xs text-slate-600">Date: {selectedPurchase.purchaseDate}</div>
              </div>
            </div>

            {/* Vendor & Details */}
            <div className="grid grid-cols-2 gap-3 my-3.5 text-xs">
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <div className="font-semibold text-slate-500 uppercase text-[10px]">Vendor / Supplier</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{selectedPurchase.vendorName}</div>
                {selectedPurchase.supplierVoucherNo && (
                  <div className="text-slate-600 mt-0.5">Supplier Ref: {selectedPurchase.supplierVoucherNo}</div>
                )}
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <div className="font-semibold text-slate-500 uppercase text-[10px]">Payment & Status</div>
                <div className={`text-sm font-bold mt-0.5 ${
                  selectedPurchase.paymentStatus === 'PAID' ? 'text-emerald-700' :
                  selectedPurchase.paymentStatus === 'PARTIALLY_PAID' ? 'text-amber-700' :
                  'text-rose-700'
                }`}>
                  {selectedPurchase.paymentStatus === 'PAID' ? '✓ Fully Paid' :
                   selectedPurchase.paymentStatus === 'PARTIALLY_PAID' ? '◑ Partially Paid' :
                   '○ Unpaid'}
                </div>
                <div className="text-slate-500 mt-0.5 text-[10px]">Date: {selectedPurchase.purchaseDate}</div>
              </div>
            </div>

            {/* Items Table */}
            <table className="w-full text-left text-xs my-3.5 border border-slate-200">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Item Description</th>
                  <th className="py-2 px-3 text-right">Quantity (KG)</th>
                  <th className="py-2 px-3 text-right">Rate / KG</th>
                  <th className="py-2 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {selectedPurchase.items?.map((itm, i) => (
                  <tr key={itm.id}>
                    <td className="py-2 px-3 text-slate-500">{i + 1}</td>
                    <td className="py-2 px-3 font-medium text-slate-900">{itm.productName || 'Product'}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatKg(itm.quantityGrams)}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatCurrency(itm.ratePerKgCents)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(itm.lineTotalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="flex justify-end my-3.5 text-xs">
              <div className="w-64 space-y-1 border-t border-slate-300 pt-2.5">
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
              <div className="mt-3 p-2.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                <strong>Notes:</strong> {selectedPurchase.notes}
              </div>
            )}

            {/* Signature Area */}
            <div className="grid grid-cols-2 gap-8 pt-7 text-center text-xs text-slate-500">
              <div className="border-t border-slate-400 pt-1.5">Prepared By</div>
              <div className="border-t border-slate-400 pt-1.5">Authorized Signature / Vendor Stamp</div>
            </div>

            {/* Modal action bar (hidden during print) */}
            <div className="mt-5 pt-3 border-t border-slate-200 flex justify-between items-center print:hidden">
              <button
                type="button"
                onClick={() => setShowVoucherModal(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-semibold transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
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
