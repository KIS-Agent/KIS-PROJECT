import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Users,
  FileText,
  Phone,
  MapPin,
  AlertCircle,
  X,
  CreditCard,
  Edit2,
} from 'lucide-react';
import {
  Party,
  PartyInput,
  VendorAccountSummary,
  formatCurrency,
  decimalToCents,
  centsToDecimal,
} from '@inventory/shared';
import { useAuth } from '../context/AuthContext';

export const Vendors: React.FC = () => {
  const { isAdmin } = useAuth();
  const [vendors, setVendors] = useState<Party[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal & Profile states
  const [showModal, setShowModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Party | null>(null);
  const [selectedSummary, setSelectedSummary] = useState<VendorAccountSummary | null>(null);
  const [selectedStatement, setSelectedStatement] = useState<any[]>([]);
  const [showStatementModal, setShowStatementModal] = useState(false);

  // Form state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openingPayable, setOpeningPayable] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadVendors = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const list = await window.electronAPI.listParties({ isVendor: true });
      setVendors(list);
    } catch (err) {
      console.error('Failed to load vendors:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVendors();
  }, []);

  const handleOpenNew = () => {
    setEditingVendor(null);
    setCode(`VND-${(vendors.length + 1).toString().padStart(3, '0')}`);
    setName('');
    setPhone('');
    setAddress('');
    setOpeningPayable('');
    setNotes('');
    setError(null);
    setShowModal(true);
  };

  const handleOpenEdit = (v: Party) => {
    setEditingVendor(v);
    setCode(v.code);
    setName(v.name);
    setPhone(v.phone || '');
    setAddress(v.address || '');
    setOpeningPayable(centsToDecimal(v.openingPayableCents).toString());
    setNotes(v.notes || '');
    setError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const input: PartyInput = {
        code: code.trim(),
        name: name.trim(),
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
        isVendor: true,
        isCustomer: editingVendor ? editingVendor.isCustomer : false,
        openingPayableCents: openingPayable ? decimalToCents(openingPayable) : 0,
        openingReceivableCents: editingVendor ? editingVendor.openingReceivableCents : 0,
        notes: notes.trim() || undefined,
        active: true,
      };

      if (editingVendor) {
        await window.electronAPI.updateParty(editingVendor.id, input);
      } else {
        await window.electronAPI.createParty(input);
      }

      setShowModal(false);
      await loadVendors();
    } catch (err: any) {
      setError(err.message || 'Failed to save vendor');
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewStatement = async (v: Party) => {
    if (!window.electronAPI || !isAdmin) return;
    try {
      const [sum, stmt] = await Promise.all([
        window.electronAPI.getVendorSummary(v.id),
        window.electronAPI.getVendorStatement(v.id),
      ]);
      setSelectedSummary(sum);
      setSelectedStatement(stmt);
      setShowStatementModal(true);
    } catch (err) {
      console.error('Failed to load statement:', err);
    }
  };

  const filtered = vendors.filter((v) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      v.name.toLowerCase().includes(term) ||
      v.code.toLowerCase().includes(term) ||
      (v.phone && v.phone.includes(term))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide">Vendor Profiles & Accounts</h1>
          <p className="text-xs text-slate-400 mt-0.5">Supplier directory, credit ledger, and running statements</p>
        </div>

        {isAdmin && (
          <button
            onClick={handleOpenNew}
            className="flex items-center gap-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-sky-950 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Vendor</span>
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor by name, code or phone number..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {/* Vendors Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((v) => (
          <div
            key={v.id}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] text-sky-400 font-semibold px-2 py-0.5 bg-sky-950/80 rounded-md border border-sky-800/40">
                    {v.code}
                  </span>
                  <h3 className="text-sm font-bold text-white mt-2">{v.name}</h3>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => handleOpenEdit(v)}
                    className="p-1.5 text-slate-400 hover:text-sky-400 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-3 space-y-1.5 text-xs text-slate-400">
                {v.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-500" />
                    <span>{v.phone}</span>
                  </div>
                )}
                {v.address && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-500" />
                    <span>{v.address}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between">
              {isAdmin ? (
                <div>
                  <div className="text-[10px] text-slate-500">Opening Balance:</div>
                  <div className="text-xs font-semibold text-rose-400">
                    {formatCurrency(v.openingPayableCents)}
                  </div>
                </div>
              ) : (
                <div className="text-[10px] text-slate-500">Supplier Verified</div>
              )}

              {isAdmin && (
                <button
                  onClick={() => handleViewStatement(v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-lg text-xs font-medium transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Statement</span>
                </button>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-full py-12 text-center text-slate-500 bg-slate-900 border border-slate-800 rounded-2xl">
            {loading ? 'Loading vendors...' : 'No vendors registered.'}
          </div>
        )}
      </div>

      {/* Add / Edit Vendor Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <h2 className="text-base font-bold text-white">
                {editingVendor ? 'Edit Vendor Details' : 'Add New Vendor'}
              </h2>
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

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1 font-medium">Vendor Code *</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Vendor / Business Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Faizan Traders"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Phone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Opening Payable (Rs.)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={openingPayable}
                    onChange={(e) => setOpeningPayable(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-right"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Grain Market, Shop 4"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100"
                />
              </div>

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
                  {submitting ? 'Saving...' : 'Save Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Running Statement Modal */}
      {showStatementModal && selectedSummary && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
              <div>
                <h2 className="text-base font-bold text-white">Vendor Financial Statement</h2>
                <p className="text-xs text-sky-400 font-semibold">{selectedSummary.vendorName}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowStatementModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Financial Summary Cards */}
            <div className="grid grid-cols-4 gap-3 mb-6 text-xs">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="text-slate-400">Total Purchases</div>
                <div className="text-sm font-bold text-white mt-1">
                  {formatCurrency(selectedSummary.totalPurchasesCents)}
                </div>
              </div>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="text-slate-400">Total Payments</div>
                <div className="text-sm font-bold text-emerald-400 mt-1">
                  {formatCurrency(selectedSummary.totalPaymentsCents)}
                </div>
              </div>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="text-slate-400">Remaining Balance</div>
                <div className="text-sm font-bold text-rose-400 mt-1">
                  {formatCurrency(selectedSummary.remainingPayableCents)}
                </div>
              </div>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="text-slate-400">Advance Given</div>
                <div className="text-sm font-bold text-indigo-400 mt-1">
                  {formatCurrency(selectedSummary.advanceCents)}
                </div>
              </div>
            </div>

            {/* Running Statement Table */}
            <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-900 border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Document No</th>
                    <th className="py-2.5 px-3 text-right">Debit (Payment)</th>
                    <th className="py-2.5 px-3 text-right">Credit (Purchase)</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {selectedStatement.map((st, i) => (
                    <tr key={i} className="hover:bg-slate-800/20">
                      <td className="py-2 px-3 text-slate-400">{st.date}</td>
                      <td className="py-2 px-3">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                          {st.type}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-300">{st.docNumber}</td>
                      <td className="py-2 px-3 text-right font-mono text-emerald-400">
                        {st.debitCents > 0 ? formatCurrency(st.debitCents) : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-rose-400">
                        {st.creditCents > 0 ? formatCurrency(st.creditCents) : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-white">
                        {formatCurrency(st.runningBalanceCents)}
                      </td>
                    </tr>
                  ))}
                  {selectedStatement.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No transactions recorded for this vendor.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
