import React, { useState, useEffect } from 'react';
import {
  Plus,
  FileText,
  Phone,
  MapPin,
  AlertCircle,
  X,
  CreditCard,
  Edit2,
  Users,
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
import { formatErrorMessage } from '../utils/errors';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { PageHeader } from '../components/ui/PageHeader';
import { TableToolbar } from '../components/ui/TableToolbar';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { ElitePlanCard } from '../components/ui/elite-plan-card';
import { Button } from '../components/ui/button';

export const Vendors: React.FC = () => {
  const { isAdmin } = useAuth();
  const [vendors, setVendors] = useState<Party[]>([]);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'TABLE' | 'CARDS'>('TABLE');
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
      setError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewStatement = async (v: Party) => {
    if (!window.electronAPI) return;
    try {
      const summary = await window.electronAPI.getVendorSummary(v.id);
      setSelectedSummary(summary);
      setSelectedStatement(summary.statement || []);
      setShowStatementModal(true);
    } catch (err) {
      console.error('Failed to load statement:', err);
      alert('Could not load vendor statement');
    }
  };

  const filtered = vendors.filter((v) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      v.name.toLowerCase().includes(term) ||
      v.code.toLowerCase().includes(term) ||
      (v.phone && v.phone.includes(term)) ||
      (v.address && v.address.toLowerCase().includes(term))
    );
  });

  const vendorColumns: ColumnDef<Party>[] = [
    {
      id: 'code',
      header: 'Code',
      cell: (v) => (
        <span className="font-mono text-xs font-semibold px-2 py-0.5 bg-[#EDF9EE] text-[#15803D] rounded-md border border-[#BDE5BF]">
          {v.code}
        </span>
      ),
      minWidth: '95px',
    },
    {
      id: 'name',
      header: 'Supplier / Vendor Name (بیوپاری)',
      cell: (v) => (
        <div>
          <span className="font-bold text-slate-900 block">{v.name}</span>
          {v.notes && <span className="text-[11px] text-slate-400 block mt-0.5">{v.notes}</span>}
        </div>
      ),
      minWidth: '160px',
    },
    {
      id: 'phone',
      header: 'Phone Number',
      cell: (v) => (
        <span className="font-mono text-slate-700 whitespace-nowrap">
          {v.phone || '-'}
        </span>
      ),
      minWidth: '120px',
    },
    {
      id: 'address',
      header: 'City / Address',
      cell: (v) => <span className="text-slate-600">{v.address || '-'}</span>,
      minWidth: '140px',
    },
    {
      id: 'openingBalance',
      header: 'Opening Balance (Rs.)',
      cell: (v) => (
        <span className="font-bold text-rose-600">
          {formatCurrency(v.openingPayableCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '130px',
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (v) => (
        <div className="flex items-center justify-end gap-1.5">
          {isAdmin && (
            <button
              onClick={() => handleViewStatement(v)}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-50 text-[#15803D] border border-slate-200 rounded-lg text-xs font-semibold transition-colors"
              title="View Account Statement"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Statement</span>
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => handleOpenEdit(v)}
              className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
              title="Edit Vendor"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
      align: 'right',
      minWidth: '140px',
      stickyRight: true,
    },
  ];

  const statementColumns: ColumnDef<any>[] = [
    {
      id: 'date',
      header: 'Date',
      cell: (st) => <span className="font-mono text-slate-600 whitespace-nowrap">{st.date}</span>,
      minWidth: '95px',
    },
    {
      id: 'type',
      header: 'Type',
      cell: (st) => (
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
            st.type === 'PAYMENT'
              ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
              : 'bg-sky-50 text-sky-700 border border-sky-200'
          }`}
        >
          {st.type}
        </span>
      ),
      minWidth: '90px',
    },
    {
      id: 'docNo',
      header: 'Document No',
      cell: (st) => (
        <span className="font-mono text-slate-900 font-bold">{st.docNumber || '-'}</span>
      ),
      minWidth: '130px',
    },
    {
      id: 'debit',
      header: 'Debit (Payment)',
      cell: (st) => (
        <span className="font-bold text-[#15803D]">
          {st.debitCents > 0 ? formatCurrency(st.debitCents) : '-'}
        </span>
      ),
      isNumeric: true,
      minWidth: '115px',
    },
    {
      id: 'credit',
      header: 'Credit (Purchase)',
      cell: (st) => (
        <span className="font-bold text-slate-900">
          {st.creditCents > 0 ? formatCurrency(st.creditCents) : '-'}
        </span>
      ),
      isNumeric: true,
      minWidth: '115px',
    },
    {
      id: 'balance',
      header: 'Balance (Rs.)',
      cell: (st) => (
        <span className="font-bold text-rose-600">
          {formatCurrency(st.runningBalanceCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '115px',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Vendor Profiles & Accounts"
        urduSubtitle="(بیوپاری و سپلائرز کھاتہ)"
        description="Supplier directory, credit ledger, and running financial statements"
        actions={
          isAdmin && (
            <button
              onClick={handleOpenNew}
              className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Vendor</span>
            </button>
          )
        }
      />

      {/* Table Toolbar */}
      <TableToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search vendor by name, code, phone, or city..."
        totalCount={vendors.length}
        filteredCount={filtered.length}
        actions={
          <SegmentedControl<'TABLE' | 'CARDS'>
            value={viewMode}
            onChange={setViewMode}
            options={[
              { id: 'TABLE', label: 'Table' },
              { id: 'CARDS', label: 'Cards' },
            ]}
          />
        }
      />

      {viewMode === 'TABLE' ? (
        <DataTable
          data={filtered}
          columns={vendorColumns}
          getRowId={(v) => v.id}
          loading={loading}
          emptyMessage="No vendors registered"
          emptySubMessage={
            search
              ? 'No vendors matched your search query. Try clearing the search filter.'
              : 'Click "Add New Vendor" to register your suppliers and trade partners.'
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
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((v) => (
            <ElitePlanCard
              key={v.id}
              subtitle={v.code}
              title={v.name}
              description={v.notes || v.address || 'Registered supplier account'}
              icon={<Users className="w-4 h-4" />}
              highlights={[
                v.phone || 'No phone',
                `Open: ${formatCurrency(v.openingPayableCents)}`,
              ]}
              actionLabel={isAdmin ? 'Statement' : undefined}
              onAction={isAdmin ? () => handleViewStatement(v) : undefined}
              secondaryAction={
                isAdmin ? (
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => handleOpenEdit(v)}
                    title="Edit Vendor"
                    className="h-8 w-8 shrink-0"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      {/* Add / Edit Vendor Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingVendor ? 'Edit Vendor Details' : 'Add New Vendor'}
              </h2>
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

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Vendor Code *</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Vendor / Party Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Haji Muhammad Aslam"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 0300-1234567"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Address / City</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Ghalla Mandi, Burewala"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  Opening Payable (Rs.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={openingPayable}
                  onChange={(e) => setOpeningPayable(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Existing balance we owe to this supplier
                </span>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 resize-none"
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
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-xs"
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[92vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Vendor Financial Statement</h2>
                <p className="text-xs text-[#15803D] font-semibold">{selectedSummary.vendorName}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowStatementModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Financial Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-medium">Total Purchases</div>
                <div className="text-sm font-bold text-slate-900 mt-1 font-mono">
                  {formatCurrency(selectedSummary.totalPurchasesCents)}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-medium">Total Payments</div>
                <div className="text-sm font-bold text-[#15803D] mt-1 font-mono">
                  {formatCurrency(selectedSummary.totalPaymentsCents)}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-medium">Remaining Payable</div>
                <div className="text-sm font-bold text-rose-600 mt-1 font-mono">
                  {formatCurrency(selectedSummary.remainingPayableCents)}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-medium">Advance Given</div>
                <div className="text-sm font-bold text-indigo-600 mt-1 font-mono">
                  {formatCurrency(selectedSummary.advanceCents)}
                </div>
              </div>
            </div>

            {/* Running Statement Table with DataTable */}
            <DataTable
              data={selectedStatement}
              columns={statementColumns}
              getRowId={(_, i) => `stmt-${i}`}
              emptyMessage="No statement entries found for this supplier"
            />
          </div>
        </div>
      )}
    </div>
  );
};
