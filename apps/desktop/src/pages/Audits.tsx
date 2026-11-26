import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  AlertCircle,
  Lock,
  Eye,
  FileCode,
  X,
} from 'lucide-react';
import { AuditLog, AuditLogChange } from '@inventory/shared';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { formatErrorMessage } from '../utils/errors';

export const Audits: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'STAFF'>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const loadAuditLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      if (!window.electronAPI) {
        throw new Error('Desktop bridge not available');
      }
      const data = await window.electronAPI.listAuditLogs({ limit: 500 });
      setLogs(data || []);
    } catch (err: any) {
      setError(formatErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAuditLogs();
  }, []);

  const getLogMeta = (log: AuditLog) => {
    const details = typeof log.details === 'object' ? log.details : null;
    const role = (log.userRole || details?.userRole || 'ADMIN').toUpperCase();
    const isStaff = role === 'EMPLOYEE' || role === 'STAFF';
    const userName = log.username || details?.username || 'user';
    const changes = (details?.changes as AuditLogChange[]) || [];
    return { details, isStaff, userName, changes };
  };

  const filteredLogs = logs.filter((log) => {
    const { details, isStaff, userName } = getLogMeta(log);

    if (roleFilter === 'ADMIN' && isStaff) return false;
    if (roleFilter === 'STAFF' && !isStaff) return false;

    if (!search) return true;
    const term = search.toLowerCase();

    return (
      userName.toLowerCase().includes(term) ||
      log.userFullName?.toLowerCase().includes(term) ||
      log.action?.toLowerCase().includes(term) ||
      log.entityType?.toLowerCase().includes(term) ||
      details?.summary?.toLowerCase().includes(term) ||
      details?.docNumber?.toLowerCase().includes(term) ||
      details?.vendorName?.toLowerCase().includes(term) ||
      details?.reason?.toLowerCase().includes(term)
    );
  });

  const totalModifications = logs.filter((l) => l.action === 'UPDATE').length;
  const staffModifications = logs.filter((l) => getLogMeta(l).isStaff).length;

  const selectedMeta = selectedLog ? getLogMeta(selectedLog) : null;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Audit Trail & Modification Ledger"
        urduTitle="(آڈٹ لاگ)"
        description="Immutable record of staff purchase edits, price revisions, and document updates"
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
              <span className="text-slate-400 uppercase tracking-wider text-[10px]">Total:</span>
              <span className="font-mono text-slate-900">{logs.length}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
              <span className="text-slate-400 uppercase tracking-wider text-[10px]">Mods:</span>
              <span className="font-mono text-amber-600">{totalModifications}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
              <span className="text-slate-400 uppercase tracking-wider text-[10px]">Staff:</span>
              <span className="font-mono text-[#15803D]">{staffModifications}</span>
            </div>
            <button
              onClick={loadAuditLogs}
              disabled={loading}
              className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold border border-slate-300 transition-colors shadow-xs"
              title="Refresh ledger"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#15803D]' : ''}`} />
              <span>Refresh</span>
            </button>
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF] rounded-xl text-xs font-medium">
              <Lock className="w-3.5 h-3.5 text-[#15803D]" />
              <span>Immutable</span>
            </div>
          </div>
        }
      />

      {/* Filter & Search Toolbar Container */}
      <section className="bg-slate-200/60 p-1.5 rounded-xl border border-slate-200/80 flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, vendor, voucher #..."
            aria-label="Search user, vendor, voucher"
            className="w-full pl-9 pr-8 py-2 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Pill Navigation Tabs */}
        <SegmentedControl<'ALL' | 'ADMIN' | 'STAFF'>
          value={roleFilter}
          onChange={setRoleFilter}
          options={[
            { id: 'ALL', label: 'All Events' },
            { id: 'ADMIN', label: 'Admin Only' },
            { id: 'STAFF', label: 'Staff Only' },
          ]}
        />

        {/* Active Records Info */}
        <div className="pr-2 hidden md:block text-xs font-semibold text-slate-500 whitespace-nowrap">
          Showing {filteredLogs.length} {filteredLogs.length === 1 ? 'event' : 'events'}
        </div>
      </section>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Row-Based Audit Table Card */}
      <main className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100/90 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 divide-x divide-slate-200 whitespace-nowrap">
                <th scope="col" className="py-3 px-3.5 w-44">User / Role</th>
                <th scope="col" className="py-3 px-3.5 w-28 text-center">Action</th>
                <th scope="col" className="py-3 px-3.5 w-40">Voucher / Doc #</th>
                <th scope="col" className="py-3 px-3.5 w-40">Vendor</th>
                <th scope="col" className="py-3 px-3.5">Changes (Old → New)</th>
                <th scope="col" className="py-3 px-3.5 w-48 text-right">Timestamp</th>
                <th scope="col" className="py-3 px-3.5 w-16 text-center">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs font-medium bg-white">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`sk-${idx}`} className="animate-pulse divide-x divide-slate-200">
                    {Array.from({ length: 7 }).map((__, cIdx) => (
                      <td key={`sk-cell-${idx}-${cIdx}`} className="py-3 px-3.5">
                        <div className="h-4 bg-slate-100 rounded w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-2">
                      <ShieldCheck className="w-10 h-10 text-slate-300" />
                      <div className="text-sm font-semibold text-slate-800">
                        No matching audit log entries found
                      </div>
                      <p className="text-xs text-slate-500 max-w-sm">
                        When staff or admin edit purchases or make adjustments, all changes will be permanently recorded here.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const { details, isStaff, userName, changes } = getLogMeta(log);

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/90 transition-colors divide-x divide-slate-200"
                    >
                      {/* User / Role */}
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              isStaff
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {isStaff ? 'STAFF' : 'ADMIN'}
                          </span>
                          <span className="font-bold text-slate-900">
                            {isStaff ? `staff: ${userName}` : `admin: ${userName}`}
                          </span>
                        </div>
                      </td>

                      {/* Action */}
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-slate-100 text-slate-700 rounded border border-slate-200">
                          {log.action}
                        </span>
                      </td>

                      {/* Voucher / Doc # */}
                      <td className="py-2.5 px-3.5 font-mono font-bold text-slate-800 whitespace-nowrap">
                        {details?.docNumber || '-'}
                      </td>

                      {/* Vendor */}
                      <td className="py-2.5 px-3.5 font-bold text-slate-800 whitespace-nowrap">
                        {details?.vendorName || '-'}
                      </td>

                      {/* Changes (Old -> New) */}
                      <td className="py-2.5 px-3.5">
                        {changes.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {changes.map((ch, idx) => (
                              <div
                                key={idx}
                                className="inline-flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded border border-slate-200 text-[11px] font-mono whitespace-nowrap"
                              >
                                <span className="text-slate-600 font-sans font-bold">
                                  {ch.fieldLabel}:
                                </span>
                                <span className="line-through text-rose-500">
                                  {String(ch.before)}
                                </span>
                                <span className="text-slate-400">→</span>
                                <span className="text-emerald-600 font-bold">
                                  {String(ch.after)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-600">
                            {details?.summary || `Modified ${log.entityType} (${log.entityId})`}
                          </span>
                        )}
                      </td>

                      {/* Timestamp */}
                      <td className="py-2.5 px-3.5 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('en-PK', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>

                      {/* Detail Button */}
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 transition-colors"
                          title="View Audit Event Payload Detail"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </main>

      {/* Detail Modal */}
      {selectedLog && selectedMeta && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileCode className="w-4 h-4 text-[#15803D]" />
                <span>Audit Event Payload Detail</span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-xs font-semibold text-slate-700 p-3 bg-slate-50 rounded-xl border border-slate-200">
                {selectedMeta.details?.summary ||
                  `Modified ${selectedLog.entityType} (${selectedLog.entityId})`}
              </div>

              {selectedMeta.details?.reason && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Reason / Note
                  </label>
                  <div className="text-xs font-semibold text-amber-800 italic p-2.5 bg-amber-50 rounded-lg border border-amber-200">
                    {selectedMeta.details.reason}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Raw Modification Items
                </label>
                {selectedMeta.changes.length > 0 ? (
                  <div className="space-y-2">
                    {selectedMeta.changes.map((b, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs gap-3"
                      >
                        <span className="font-bold text-slate-700">{b.fieldLabel}</span>
                        <div className="font-mono font-bold whitespace-nowrap">
                          <span className="line-through text-rose-500 mr-1.5">
                            {String(b.before)}
                          </span>
                          <span className="text-slate-400">→</span>
                          <span className="text-emerald-600 ml-1.5">{String(b.after)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    No field-level diff items recorded for this event.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
