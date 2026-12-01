import React, { useState, useEffect } from 'react';
import {
  Plus,
  FileText,
  Phone,
  MapPin,
  AlertCircle,
  X,
  Edit2,
  Users,
} from 'lucide-react';
import {
  Party,
  PartyInput,
  CustomerAccountSummary,
  formatCurrency,
  decimalToCents,
  centsToDecimal,
} from '@inventory/shared';
import { formatErrorMessage } from '../utils/errors';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { PageHeader } from '../components/ui/PageHeader';
import { TableToolbar } from '../components/ui/TableToolbar';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { ElitePlanCard } from '../components/ui/elite-plan-card';
import { Button } from '../components/ui/button';

export const Customers: React.FC = () => {
  const [customers, setCustomers] = useState<Party[]>([]);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'TABLE' | 'CARDS'>('TABLE');
  const [loading, setLoading] = useState(true);

  // Modal & Profile states
  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Party | null>(null);
  const [selectedSummary, setSelectedSummary] = useState<CustomerAccountSummary | null>(null);
  const [showStatementModal, setShowStatementModal] = useState(false);

  // Form state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openingReceivable, setOpeningReceivable] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadCustomers = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const list = await window.electronAPI.listParties({ isCustomer: true });
      setCustomers(list);
    } catch (err) {
      console.error('Failed to load customers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const handleOpenNew = () => {
    setEditingCustomer(null);
    setCode(`CUST-${(customers.length + 1).toString().padStart(3, '0')}`);
    setName('');
    setPhone('');
    setAddress('');
    setOpeningReceivable('');
    setNotes('');
    setError(null);
    setShowModal(true);
  };

  const handleOpenEdit = (c: Party) => {
    setEditingCustomer(c);
    setCode(c.code);
    setName(c.name);
    setPhone(c.phone || '');
    setAddress(c.address || '');
    setOpeningReceivable(centsToDecimal(c.openingReceivableCents).toString());
    setNotes(c.notes || '');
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
        isCustomer: true,
        isVendor: editingCustomer ? editingCustomer.isVendor : false,
        openingReceivableCents: openingReceivable ? decimalToCents(openingReceivable) : 0,
        openingPayableCents: editingCustomer ? editingCustomer.openingPayableCents : 0,
        notes: notes.trim() || undefined,
        active: true,
      };

      if (editingCustomer) {
        await window.electronAPI.updateParty(editingCustomer.id, input);
      } else {
        await window.electronAPI.createParty(input);
      }

      setShowModal(false);
      await loadCustomers();
    } catch (err: any) {
      setError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewSummary = async (c: Party) => {
    if (!window.electronAPI) return;
    try {
      const summary = await window.electronAPI.getCustomerSummary(c.id);
      setSelectedSummary(summary);
      setShowStatementModal(true);
    } catch (err) {
      console.error('Failed to load customer summary:', err);
      alert('Could not load customer summary');
    }
  };

  const filtered = customers.filter((c) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(term) ||
      c.code.toLowerCase().includes(term) ||
      (c.phone && c.phone.includes(term)) ||
      (c.address && c.address.toLowerCase().includes(term))
    );
  });

  const customerColumns: ColumnDef<Party>[] = [
    {
      id: 'code',
      header: 'Code',
      cell: (c) => (
        <span className="font-mono text-xs font-semibold px-2 py-0.5 bg-[#EDF9EE] text-[#15803D] rounded-md border border-[#BDE5BF]">
          {c.code}
        </span>
      ),
      minWidth: '95px',
    },
    {
      id: 'name',
      header: 'Customer Name (گاہک)',
      cell: (c) => (
        <div>
          <span className="font-bold text-slate-900 block">{c.name}</span>
          {c.notes && <span className="text-[11px] text-slate-400 block mt-0.5">{c.notes}</span>}
        </div>
      ),
      minWidth: '160px',
    },
    {
      id: 'phone',
      header: 'Phone Number',
      cell: (c) => (
        <span className="font-mono text-slate-700 whitespace-nowrap">
          {c.phone || '-'}
        </span>
      ),
      minWidth: '120px',
    },
    {
      id: 'address',
      header: 'Address / Location',
      cell: (c) => <span className="text-slate-600">{c.address || '-'}</span>,
      minWidth: '140px',
    },
    {
      id: 'openingReceivable',
      header: 'Opening Receivable (Rs.)',
      cell: (c) => (
        <span className="font-bold text-[#15803D]">
          {formatCurrency(c.openingReceivableCents)}
        </span>
      ),
      isNumeric: true,
      minWidth: '135px',
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (c) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => handleViewSummary(c)}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-50 text-[#15803D] border border-slate-200 rounded-lg text-xs font-semibold transition-colors"
            title="View Account Profile"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>
          <button
            onClick={() => handleOpenEdit(c)}
            className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
            title="Edit Customer"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
      align: 'right',
      minWidth: '130px',
      stickyRight: true,
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Customer Directory & Profiles"
        urduSubtitle="(گاہک اور خریداروں کی فہرست)"
        description="Buyer directory, credit balances, and individual customer account summaries"
        actions={
          <button
            onClick={handleOpenNew}
            className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Customer</span>
          </button>
        }
      />

      {/* Table Toolbar */}
      <TableToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search customer by name, code, phone, or address..."
        totalCount={customers.length}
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
          columns={customerColumns}
          getRowId={(c) => c.id}
          loading={loading}
          emptyMessage="No customers registered"
          emptySubMessage={
            search
              ? 'No customers matched your search query. Try clearing the search filter.'
              : 'Click "Add New Customer" above to register buyer accounts and record balances.'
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
          {filtered.map((c) => (
            <ElitePlanCard
              key={c.id}
              subtitle={c.code}
              title={c.name}
              description={c.notes || c.address || 'Registered customer account'}
              icon={<Users className="w-4 h-4" />}
              highlights={[
                c.phone || 'No phone',
                `Open: ${formatCurrency(c.openingReceivableCents)}`,
              ]}
              actionLabel="View Profile"
              onAction={() => handleViewSummary(c)}
              secondaryAction={
                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => handleOpenEdit(c)}
                  title="Edit Customer"
                  className="h-8 w-8 shrink-0"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </Button>
              }
            />
          ))}
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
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
                <label className="block text-slate-700 mb-1 font-medium">Customer Code *</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Customer Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Mian Tariq Mahmood"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 0300-9876543"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Address / Location</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Grain Market, Vehari"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  Opening Receivable (Rs.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={openingReceivable}
                  onChange={(e) => setOpeningReceivable(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Existing balance this buyer owes to the shop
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
                  {submitting ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Financial Summary Modal */}
      {showStatementModal && selectedSummary && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Customer Account Profile</h2>
                <p className="text-xs text-[#15803D] font-semibold">{selectedSummary.customerName}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowStatementModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-medium">Total Billed Sales</div>
                <div className="text-base font-bold text-slate-900 mt-1 font-mono">
                  {formatCurrency(selectedSummary.totalSalesCents)}
                </div>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-medium">Total Receipts Collected</div>
                <div className="text-base font-bold text-[#15803D] mt-1 font-mono">
                  {formatCurrency(selectedSummary.totalReceiptsCents)}
                </div>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-medium">Outstanding Receivable</div>
                <div className="text-base font-bold text-rose-600 mt-1 font-mono">
                  {formatCurrency(selectedSummary.remainingReceivableCents)}
                </div>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div className="text-slate-500 font-medium">Customer Advance Deposit</div>
                <div className="text-base font-bold text-indigo-600 mt-1 font-mono">
                  {formatCurrency(selectedSummary.advanceCents)}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowStatementModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
