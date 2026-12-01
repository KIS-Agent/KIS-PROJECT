import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Printer,
  Trash2,
  AlertCircle,
  TrendingUp,
  X,
  PackagePlus,
  UserPlus,
} from 'lucide-react';
import {
  Sale,
  Party,
  Product,
  PaymentMethod,
  formatCurrency,
  formatKg,
  kgToGrams,
  decimalToCents,
} from '@inventory/shared';
import { formatErrorMessage } from '../utils/errors';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { PageHeader } from '../components/ui/PageHeader';
import { TableToolbar } from '../components/ui/TableToolbar';
import { StatusBadge } from '../components/ui/StatusBadge';

export const Sales: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  // Form State
  const [customerId, setCustomerId] = useState('');
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [initialReceipt, setInitialReceipt] = useState<number | string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [items, setItems] = useState<Array<{ productId: string; quantityKg: string; ratePerKg: string }>>([
    { productId: '', quantityKg: '', ratePerKg: '' },
  ]);
  const [expenses, setExpenses] = useState<Array<{ description: string; amount: string }>>([]);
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

  // Quick Add Customer Modal State
  const [showQuickCustomerModal, setShowQuickCustomerModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustCode, setNewCustCode] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [quickCustomerError, setQuickCustomerError] = useState<string | null>(null);
  const [creatingCustomer, setCreatingCustomer] = useState(false);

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

      // Auto-assign new product to the target row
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

  const openQuickCustomerModal = () => {
    setNewCustName('');
    setNewCustCode(`CUST-${(customers.length + 1).toString().padStart(3, '0')}`);
    setNewCustPhone('');
    setNewCustAddress('');
    setQuickCustomerError(null);
    setShowQuickCustomerModal(true);
  };

  const handleCreateQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickCustomerError(null);
    setCreatingCustomer(true);

    try {
      if (!window.electronAPI) throw new Error('Desktop bridge not connected');
      const created = await window.electronAPI.createParty({
        code: newCustCode.trim() || `CUST-${Date.now().toString().slice(-4)}`,
        name: newCustName.trim(),
        phone: newCustPhone.trim() || undefined,
        address: newCustAddress.trim() || undefined,
        isCustomer: true,
        isVendor: false,
        openingReceivableCents: 0,
        openingPayableCents: 0,
        active: true,
      });

      const updatedCustomers = await window.electronAPI.listParties({ isCustomer: true, activeOnly: true });
      setCustomers(updatedCustomers);
      setCustomerId(created.id);
      setShowQuickCustomerModal(false);
    } catch (err: any) {
      setQuickCustomerError(formatErrorMessage(err));
    } finally {
      setCreatingCustomer(false);
    }
  };

  const loadAll = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const [sList, cList, prList] = await Promise.all([
        window.electronAPI.listSales(),
        window.electronAPI.listParties({ isCustomer: true, activeOnly: true }),
        window.electronAPI.listProducts({ activeOnly: true }),
      ]);
      setSales(sList);
      setCustomers(cList);
      setProducts(prList);
    } catch (err) {
      console.error('Failed to load sales:', err);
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

  const handleAddExpense = () => {
    setExpenses([...expenses, { description: '', amount: '' }]);
  };

  const handleRemoveExpense = (index: number) => {
    setExpenses(expenses.filter((_, i) => i !== index));
  };

  const handleExpenseChange = (index: number, field: string, value: string) => {
    const updated = [...expenses];
    (updated[index] as any)[field] = value;
    setExpenses(updated);
  };

  const calculateLineTotal = (item: { quantityKg: string; ratePerKg: string }) => {
    const q = parseFloat(item.quantityKg) || 0;
    const r = parseFloat(item.ratePerKg) || 0;
    return q * r;
  };

  const subtotal = items.reduce((acc, itm) => acc + calculateLineTotal(itm), 0);
  const totalExpenses = expenses.reduce((acc, exp) => acc + (parseFloat(exp.amount) || 0), 0);
  const grandTotal = subtotal + totalExpenses;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!customerId) {
      setFormError('Please select a customer');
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
        saleDate,
        customerId,
        items: validItems.map((i) => ({
          productId: i.productId,
          quantityGrams: kgToGrams(i.quantityKg),
          ratePerKgCents: decimalToCents(i.ratePerKg),
        })),
        expenses: expenses
          .filter((exp) => exp.description.trim() && parseFloat(exp.amount) > 0)
          .map((exp) => ({
            description: exp.description.trim(),
            amountCents: decimalToCents(exp.amount),
          })),
        initialReceiptCents: initialReceipt ? decimalToCents(initialReceipt) : 0,
        paymentMethod,
        notes: notes.trim() || undefined,
      };

      const created = await window.electronAPI.createSale(payload);
      handleCloseNewModal();
      resetForm();
      await loadAll();
      setSelectedSale(created);
      setShowInvoiceModal(true);
    } catch (err: any) {
      setFormError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCustomerId('');
    setSaleDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setInitialReceipt('');
    setItems([{ productId: '', quantityKg: '', ratePerKg: '' }]);
    setExpenses([]);
    setFormError(null);
  };

  const handleViewInvoice = async (s: Sale) => {
    const full = await window.electronAPI.getSaleById(s.id);
    setSelectedSale(full || s);
    setShowInvoiceModal(true);
  };

  const filtered = sales.filter((s) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      s.docNumber.toLowerCase().includes(term) ||
      (s.customerName && s.customerName.toLowerCase().includes(term))
    );
  });

  const saleColumns: ColumnDef<Sale>[] = [
    {
      id: 'invoice',
      header: 'Invoice No',
      cell: (s) => (
        <span className="font-mono font-bold text-slate-900 whitespace-nowrap">
          {s.docNumber}
        </span>
      ),
      minWidth: '125px',
    },
    {
      id: 'date',
      header: 'Date',
      cell: (s) => (
        <span className="font-mono text-slate-600 whitespace-nowrap">
          {s.saleDate}
        </span>
      ),
      minWidth: '95px',
    },
    {
      id: 'customer',
      header: 'Customer (گاہک)',
      cell: (s) => (
        <span className="font-bold text-slate-900">
          {s.customerName || 'Customer'}
        </span>
      ),
      minWidth: '140px',
    },
    {
      id: 'subtotal',
      header: 'Subtotal (Rs.)',
      cell: (s) => (
        <span className="text-slate-700">
          {formatCurrency(s.subtotalCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '110px',
    },
    {
      id: 'expenses',
      header: 'Trade Exp. (Rs.)',
      cell: (s) => (
        <span className="text-slate-500">
          {formatCurrency(s.totalExpenseCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '110px',
    },
    {
      id: 'grandTotal',
      header: 'Grand Total (Rs.)',
      cell: (s) => (
        <span className="font-bold text-[#15803D]">
          {formatCurrency(s.totalAmountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '120px',
    },
    {
      id: 'received',
      header: 'Received (Rs.)',
      cell: (s) => (
        <span className="font-semibold text-slate-800">
          {formatCurrency(s.receivedAmountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '110px',
    },
    {
      id: 'remaining',
      header: 'Remaining (Rs.)',
      cell: (s) => (
        <span className="font-bold text-rose-600">
          {formatCurrency(s.remainingAmountCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '115px',
    },
    {
      id: 'status',
      header: 'Payment Status',
      cell: (s) => <StatusBadge status={s.paymentStatus} />,
      align: 'center',
      minWidth: '110px',
    },
    {
      id: 'sync',
      header: 'Sync',
      cell: (s) => <StatusBadge status={s.syncStatus} />,
      align: 'center',
      minWidth: '95px',
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (s) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => handleViewInvoice(s)}
            className="p-1.5 text-slate-400 hover:text-[#15803D] hover:bg-emerald-50 rounded-lg transition-colors"
            title="Print / View Invoice"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      ),
      align: 'right',
      minWidth: '80px',
      stickyRight: true,
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Selling (Sales) Management"
        urduSubtitle="(فروخت و گاہک بل)"
        description="Sales invoices, outbound stock in KG, and customer receivables"
        actions={
          <button
            onClick={() => {
              resetForm();
              setShowNewModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Sale Invoice</span>
          </button>
        }
      />

      {/* Table Toolbar */}
      <TableToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search sale by invoice number or customer name..."
      />

      {/* Shared DataTable */}
      <DataTable
        data={filtered}
        columns={saleColumns}
        getRowId={(s) => s.id}
        loading={loading}
        emptyMessage="No sales found"
        emptySubMessage={
          search
            ? 'No records matched your search query. Try clearing the search filter.'
            : 'No sales invoices have been recorded yet. Click "New Sale Invoice" above.'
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

      {/* New Sale Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* 1. Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-100 border border-emerald-200 text-[#15803D] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base font-extrabold text-slate-900">Create Sales Invoice</h2>
                    <span dir="rtl" lang="ur" className="font-urdu text-sm font-bold text-[#15803D]">
                      نیا بل فروخت
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Issue sales voucher in KG, record trade expenses and collections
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

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-xs">
              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                {formError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* 2. Top Customer Section */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-slate-700 font-semibold">
                        Select Customer <span dir="rtl" className="font-urdu">(گاہک)</span> *
                      </label>
                      <button
                        type="button"
                        onClick={openQuickCustomerModal}
                        className="text-[#15803D] hover:text-[#166534] flex items-center gap-1 font-semibold hover:underline text-[11px]"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>+ Add Customer</span>
                      </button>
                    </div>
                    <select
                      required
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                    >
                      <option value="">
                        {customers.length === 0
                          ? '-- No Customers Yet (Click "+ Add Customer") --'
                          : '-- Choose Customer --'}
                      </option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 mb-1.5 font-semibold">Sale Date *</label>
                    <input
                      type="date"
                      required
                      value={saleDate}
                      onChange={(e) => setSaleDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                </div>

                {/* 3. Line Items Section */}
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-slate-800">Sale Line Items (Kilograms)</span>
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
                            No products registered yet. Click <strong>+ Add Product</strong> to register your products.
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

                {/* 4. Trade Expenses Section */}
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-bold text-slate-800">
                      Sale-Specific Expenses (Carriage, Loading, etc.)
                    </span>
                    <button
                      type="button"
                      onClick={handleAddExpense}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 text-xs font-semibold shadow-xs transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Expense</span>
                    </button>
                  </div>

                  <div className="p-4 space-y-2">
                    {expenses.map((exp, idx) => (
                      <div key={idx} className="flex items-center gap-3">
                        <input
                          type="text"
                          placeholder="Expense Description (e.g. Carriage)"
                          value={exp.description}
                          onChange={(e) => handleExpenseChange(idx, 'description', e.target.value)}
                          className="flex-1 px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Amount (Rs.)"
                          value={exp.amount}
                          onChange={(e) => handleExpenseChange(idx, 'amount', e.target.value)}
                          className="w-36 px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 text-right font-mono focus:outline-none focus:border-[#15803D]"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveExpense(idx)}
                          className="p-2 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    {expenses.length === 0 && (
                      <div className="border border-dashed border-slate-300 bg-slate-50/70 rounded-xl py-4 text-center text-slate-500">
                        No additional carriage or loading expenses added.
                      </div>
                    )}
                  </div>
                </div>

                {/* 5. Payment Section */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-700 mb-1.5 font-semibold">
                      Initial Receipt / Advance (Rs.)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialReceipt}
                      onChange={(e) => setInitialReceipt(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-xs rounded-lg text-slate-900 text-right font-mono font-medium focus:outline-none focus:border-[#15803D]"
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
                  <label className="block text-slate-700 mb-1 font-semibold">Notes</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional invoice notes..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D] focus:bg-white h-14 resize-none"
                  />
                </div>
              </div>

              {/* 6. Dark Slate Summary Footer */}
              <div className="bg-slate-900 px-6 py-3.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4 shrink-0">
                <div className="flex flex-wrap items-center gap-5 text-xs">
                  <div className="text-slate-300">
                    <span className="text-slate-400">Subtotal:</span>{' '}
                    <span className="font-mono font-bold text-white">
                      Rs. {subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="text-slate-300">
                    <span className="text-slate-400">Expenses:</span>{' '}
                    <span className="font-mono font-bold text-white">
                      Rs. {totalExpenses.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="text-sm">
                    <span className="text-slate-300 font-semibold">Net Payable:</span>{' '}
                    <span className="font-mono font-extrabold text-emerald-400">
                      Rs. {grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                    {submitting ? 'Saving Invoice...' : '+ Save & Issue Voucher'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {showInvoiceModal && selectedSale && (
        <div
          onClick={() => setShowInvoiceModal(false)}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white text-slate-900 rounded-2xl shadow-2xl p-5 sm:p-6 overflow-y-auto max-h-[90vh] printable-area"
          >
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
                <div className="inline-block px-2.5 py-0.5 rounded bg-[#15803D] text-white text-[10px] font-extrabold uppercase tracking-wider mb-1">
                  SALES INVOICE
                </div>
                <div className="text-sm font-mono font-bold text-slate-900">{selectedSale.docNumber}</div>
                <div className="text-xs text-slate-600">Date: {selectedSale.saleDate}</div>
              </div>
            </div>

            <div className="my-3.5 p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
              <div className="font-semibold text-slate-500 uppercase text-[10px]">Billed To (Customer):</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">{selectedSale.customerName}</div>
            </div>

            <table className="w-full text-left text-xs my-3.5 border border-slate-200">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Product</th>
                  <th className="py-2 px-3 text-right">Quantity (KG)</th>
                  <th className="py-2 px-3 text-right">Rate / KG</th>
                  <th className="py-2 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {selectedSale.items?.map((itm, i) => (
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

            <div className="flex justify-end my-3.5 text-xs">
              <div className="w-64 space-y-1 border-t border-slate-300 pt-2.5">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatCurrency(selectedSale.subtotalCents)}</span>
                </div>
                {selectedSale.totalExpenseCents > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Expenses:</span>
                    <span>{formatCurrency(selectedSale.totalExpenseCents)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm">
                  <span>Total Amount:</span>
                  <span>{formatCurrency(selectedSale.totalAmountCents)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Received Amount:</span>
                  <span>{formatCurrency(selectedSale.receivedAmountCents)}</span>
                </div>
                <div className="flex justify-between font-bold text-rose-700">
                  <span>Balance Due:</span>
                  <span>{formatCurrency(selectedSale.remainingAmountCents)}</span>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-200 flex justify-between items-center print:hidden">
              <button
                type="button"
                onClick={() => setShowInvoiceModal(false)}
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
                <span>Print Invoice</span>
              </button>
            </div>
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

      {/* Quick Add Customer Modal */}
      {showQuickCustomerModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2 text-sky-400 font-bold text-sm">
                <UserPlus className="w-5 h-5" />
                <span>Add New Customer</span>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickCustomerModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {quickCustomerError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{quickCustomerError}</span>
              </div>
            )}

            <form onSubmit={handleCreateQuickCustomer} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Customer / Trader Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="e.g. Al-Rehman Traders, Tariq Mehmood"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Customer Code *</label>
                  <input
                    type="text"
                    required
                    value={newCustCode}
                    onChange={(e) => setNewCustCode(e.target.value)}
                    placeholder="CUST-001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Phone Number</label>
                  <input
                    type="text"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Address / Market Location</label>
                <input
                  type="text"
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  placeholder="e.g. Shop #14, Grain Market"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickCustomerModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingCustomer}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-medium shadow-md shadow-sky-950"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{creatingCustomer ? 'Saving...' : 'Save Customer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
