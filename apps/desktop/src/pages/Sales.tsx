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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Create Sales Invoice</h2>
                  <p className="text-xs text-slate-500">Issue sales voucher in KG, record trade expenses and collections</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseNewModal}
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

            <form onSubmit={handleSubmit} className="space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-slate-700 font-medium">Select Customer *</label>
                    <button
                      type="button"
                      onClick={openQuickCustomerModal}
                      className="text-sky-400 hover:text-sky-300 flex items-center gap-1 font-medium hover:underline text-[11px]"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>+ Add Customer</span>
                    </button>
                  </div>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900"
                  >
                    <option value="">
                      {customers.length === 0 ? '-- No Customers Yet (Click "+ Add Customer") --' : '-- Choose Customer --'}
                    </option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1.5 font-medium">Sale Date *</label>
                  <input
                    type="date"
                    required
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900"
                  />
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-semibold text-slate-800">Sale Line Items (Kilograms)</span>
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
                      className="flex items-center gap-1.5 px-3 py-1 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-400 border border-emerald-500/40 rounded-lg text-xs font-medium"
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
                        <span>No products registered yet. Click <strong>+ Add Product</strong> to register your products.</span>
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

                        <div className="w-36 text-right font-bold text-[#15803D]">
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
              </div>

              {/* Sale Expenses */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-semibold text-slate-800">Sale-Specific Expenses (Carriage, Loading, etc.)</span>
                  <button
                    type="button"
                    onClick={handleAddExpense}
                    className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Expense</span>
                  </button>
                </div>

                <div className="p-3 space-y-2">
                  {expenses.map((exp, idx) => (
                    <div key={idx} className="flex items-center gap-3">
                      <input
                        type="text"
                        placeholder="Expense Description (e.g. Carriage)"
                        value={exp.description}
                        onChange={(e) => handleExpenseChange(idx, 'description', e.target.value)}
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Amount (Rs.)"
                        value={exp.amount}
                        onChange={(e) => handleExpenseChange(idx, 'amount', e.target.value)}
                        className="w-36 px-3 py-1.5 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900 text-right"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveExpense(idx)}
                        className="p-1.5 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {expenses.length === 0 && (
                    <div className="text-slate-500 text-center py-2">No additional expenses added.</div>
                  )}
                </div>
              </div>

              {/* Collections & Totals */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Initial Receipt / Advance (Rs.)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialReceipt}
                      onChange={(e) => setInitialReceipt(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-slate-900 text-right font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-medium">Payment Method</label>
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

                <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-sm font-bold">
                  <span className="text-slate-700">Total Invoice Amount:</span>
                  <span className="text-emerald-400 text-base">
                    Rs. {grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                  className="px-5 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl font-semibold shadow-md shadow-emerald-950 disabled:opacity-50"
                >
                  {submitting ? 'Saving Invoice...' : 'Save & Print Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {showInvoiceModal && selectedSale && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-2xl bg-white text-slate-900 rounded-2xl shadow-2xl p-8 overflow-y-auto max-h-[95vh] printable-area">
            <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
              <div>
                <h2 className="text-xl font-black uppercase tracking-wider text-slate-900">SALES INVOICE</h2>
                <div className="text-xs text-slate-600 mt-1">Enterprise Trading System</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-mono font-bold text-slate-900">{selectedSale.docNumber}</div>
                <div className="text-xs text-slate-600">Date: {selectedSale.saleDate}</div>
              </div>
            </div>

            <div className="my-6 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs">
              <div className="font-semibold text-slate-500 uppercase">Billed To (Customer):</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">{selectedSale.customerName}</div>
            </div>

            <table className="w-full text-left text-xs my-6 border border-slate-200">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3 text-right">Quantity (KG)</th>
                  <th className="py-2.5 px-3 text-right">Rate / KG</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {selectedSale.items?.map((itm, i) => (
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

            <div className="flex justify-end my-6 text-xs">
              <div className="w-64 space-y-1.5 border-t border-slate-300 pt-3">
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

            <div className="mt-8 pt-4 border-t border-slate-200 flex justify-between items-center print:hidden">
              <button
                type="button"
                onClick={() => setShowInvoiceModal(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 px-5 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg text-xs font-semibold shadow"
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
