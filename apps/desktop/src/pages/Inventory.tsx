import React, { useState, useEffect } from 'react';
import {
  Boxes,
  Plus,
  Search,
  AlertTriangle,
  SlidersHorizontal,
  History,
  X,
  CheckCircle2,
  PackagePlus,
} from 'lucide-react';
import {
  ProductStockSummary,
  StockMovement,
  formatCurrency,
  formatKg,
  kgToGrams,
  decimalToCents,
  gramsToKg,
  centsToDecimal,
} from '@inventory/shared';

export const Inventory: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'STOCK' | 'MOVEMENTS'>('STOCK');
  const [stockSummaries, setStockSummaries] = useState<ProductStockSummary[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [showProductModal, setShowProductModal] = useState(false);
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);

  // New Product Form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [openingKg, setOpeningKg] = useState('');
  const [openingVal, setOpeningVal] = useState('');
  const [reorderKg, setReorderKg] = useState('');
  const [productError, setProductError] = useState<string | null>(null);

  // Adjustment Form
  const [adjProductId, setAdjProductId] = useState('');
  const [adjType, setAdjType] = useState<'INCREASE' | 'DECREASE'>('INCREASE');
  const [adjQtyKg, setAdjQtyKg] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjError, setAdjError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const [summaries, mvts] = await Promise.all([
        window.electronAPI.listAllStockSummaries(),
        window.electronAPI.listStockMovements({ limit: 100 }),
      ]);
      setStockSummaries(summaries);
      setMovements(mvts);
    } catch (err) {
      console.error('Failed to load inventory data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductError(null);
    setSubmitting(true);

    try {
      await window.electronAPI.createProduct({
        code: code.trim(),
        name: name.trim(),
        sku: sku.trim() || undefined,
        unit: 'KG',
        openingQuantityGrams: openingKg ? kgToGrams(openingKg) : 0,
        openingValueCents: openingVal ? decimalToCents(openingVal) : 0,
        reorderThresholdGrams: reorderKg ? kgToGrams(reorderKg) : undefined,
        active: true,
      });

      setShowProductModal(false);
      resetProductForm();
      await loadData();
    } catch (err: any) {
      setProductError(err.message || 'Failed to create product');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjError(null);

    const qtyGrams = kgToGrams(adjQtyKg);
    if (qtyGrams <= 0) {
      setAdjError('Please enter a valid quantity in KG');
      return;
    }

    setSubmitting(true);
    try {
      await window.electronAPI.recordAdjustment({
        productId: adjProductId,
        adjustmentType: adjType,
        quantityGrams: qtyGrams,
        reason: adjReason.trim(),
      });

      setShowAdjustmentModal(false);
      resetAdjForm();
      await loadData();
    } catch (err: any) {
      setAdjError(err.message || 'Failed to record stock adjustment');
    } finally {
      setSubmitting(false);
    }
  };

  const resetProductForm = () => {
    setCode(`PRD-${(stockSummaries.length + 1).toString().padStart(3, '0')}`);
    setName('');
    setSku('');
    setOpeningKg('');
    setOpeningVal('');
    setReorderKg('');
    setProductError(null);
  };

  const resetAdjForm = () => {
    setAdjProductId('');
    setAdjType('INCREASE');
    setAdjQtyKg('');
    setAdjReason('');
    setAdjError(null);
  };

  const filteredStock = stockSummaries.filter((s) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return s.productName.toLowerCase().includes(term) || (s.sku && s.sku.toLowerCase().includes(term));
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide">Inventory & Stock Tracking</h1>
          <p className="text-xs text-slate-400 mt-0.5">Calculated stock in KG, weighted average cost, and audit ledger</p>
        </div>

        <div className="flex gap-2.5">
          <button
            onClick={() => {
              resetAdjForm();
              setShowAdjustmentModal(true);
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Stock Adjustment</span>
          </button>
          <button
            onClick={() => {
              resetProductForm();
              setShowProductModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-sky-950 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('STOCK')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeTab === 'STOCK'
                ? 'bg-sky-600 text-white shadow-md shadow-sky-950'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>Stock Balances</span>
          </button>
          <button
            onClick={() => setActiveTab('MOVEMENTS')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeTab === 'MOVEMENTS'
                ? 'bg-sky-600 text-white shadow-md shadow-sky-950'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Movement Audit Ledger</span>
          </button>
        </div>

        {activeTab === 'STOCK' && (
          <div className="relative w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Tab Content: Stock Balances */}
      {activeTab === 'STOCK' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/80 text-slate-400 font-medium">
                  <th className="py-3 px-4">Product Name</th>
                  <th className="py-3 px-4">Category / SKU</th>
                  <th className="py-3 px-4 text-right">Opening (KG)</th>
                  <th className="py-3 px-4 text-right">Purchased (KG)</th>
                  <th className="py-3 px-4 text-right">Sold (KG)</th>
                  <th className="py-3 px-4 text-right font-bold text-slate-200">Current Stock</th>
                  <th className="py-3 px-4 text-right">Avg Cost / KG</th>
                  <th className="py-3 px-4 text-right font-bold text-slate-200">Valuation</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredStock.map((s) => (
                  <tr key={s.productId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-100">{s.productName}</td>
                    <td className="py-3 px-4 font-mono text-slate-400">{s.sku || '-'}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-400">{formatKg(s.openingQuantityGrams)}</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-400">+{formatKg(s.purchasedQuantityGrams)}</td>
                    <td className="py-3 px-4 text-right font-mono text-rose-400">-{formatKg(s.soldQuantityGrams)}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-sky-400">
                      {formatKg(s.currentStockGrams)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300">
                      {formatCurrency(s.averageAcquisitionCostCents)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-white">
                      {formatCurrency(s.estimatedValuationCents)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {s.isLowStock ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950 text-amber-400 border border-amber-800/40">
                          <AlertTriangle className="w-3 h-3" />
                          Low Stock
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-950 text-emerald-400 border border-emerald-800/40">
                          Normal
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredStock.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      {loading ? (
                        'Loading stock...'
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-3">
                          <PackagePlus className="w-10 h-10 text-slate-600" />
                          <div className="text-sm font-medium text-slate-300">No products registered yet</div>
                          <p className="text-xs text-slate-500 max-w-sm">
                            Add your commodities, raw goods, or packaged items (e.g. Rice, Wheat, Sugar, Spices) to track stock and costs.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              resetProductForm();
                              setShowProductModal(true);
                            }}
                            className="mt-1 flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-sky-950 transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add Your First Product</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Content: Movement Audit Ledger */}
      {activeTab === 'MOVEMENTS' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/80 text-slate-400 font-medium">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4">Ref Document</th>
                  <th className="py-3 px-4 text-right">Quantity (KG)</th>
                  <th className="py-3 px-4 text-right">Unit Rate</th>
                  <th className="py-3 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 text-slate-400">{m.createdAt.slice(0, 16).replace('T', ' ')}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-200">
                        {m.movementType}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">{m.referenceDocNo || '-'}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold ${
                        m.quantityGrams > 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {m.quantityGrams > 0 ? `+${formatKg(m.quantityGrams)}` : formatKg(m.quantityGrams)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300">
                      {m.unitCostCents > 0 ? formatCurrency(m.unitCostCents) : '-'}
                    </td>
                    <td className="py-3 px-4 text-slate-400">{m.notes || '-'}</td>
                  </tr>
                ))}
                {movements.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No stock movement audit records yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Product Modal */}
      {showProductModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <h2 className="text-base font-bold text-white">Add New Product</h2>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {productError && (
              <div className="mb-4 p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-300">
                {productError}
              </div>
            )}

            <form onSubmit={handleCreateProduct} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1 font-medium">Product Code *</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Product Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Basmati Rice Super Kernel"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Product Category / SKU</label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="e.g. Grains, Spices, Oil, Pulses"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Unit of Measure</label>
                  <input
                    type="text"
                    disabled
                    value="KG (Kilogram)"
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Opening Stock (KG)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={openingKg}
                    onChange={(e) => setOpeningKg(e.target.value)}
                    placeholder="0.000"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-right"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Opening Valuation (Rs.)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={openingVal}
                    onChange={(e) => setOpeningVal(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-right"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Low Stock Warning Threshold (KG)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={reorderKg}
                  onChange={(e) => setReorderKg(e.target.value)}
                  placeholder="e.g. 100.000"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-right"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-semibold"
                >
                  {submitting ? 'Creating...' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {showAdjustmentModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <h2 className="text-base font-bold text-white">Manual Stock Adjustment</h2>
              <button
                type="button"
                onClick={() => setShowAdjustmentModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {adjError && (
              <div className="mb-4 p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-300">
                {adjError}
              </div>
            )}

            <form onSubmit={handleRecordAdjustment} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1 font-medium">Select Product *</label>
                <select
                  required
                  value={adjProductId}
                  onChange={(e) => setAdjProductId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                >
                  <option value="">-- Choose Product --</option>
                  {stockSummaries.map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.productName} (Current: {formatKg(p.currentStockGrams)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Adjustment Type *</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                  >
                    <option value="INCREASE">Increase (+)</option>
                    <option value="DECREASE">Decrease (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Quantity (KG) *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={adjQtyKg}
                    onChange={(e) => setAdjQtyKg(e.target.value)}
                    placeholder="0.000"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-right"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Reason *</label>
                <input
                  type="text"
                  required
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="e.g. Physical inventory count discrepancy"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAdjustmentModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-semibold"
                >
                  {submitting ? 'Applying...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
