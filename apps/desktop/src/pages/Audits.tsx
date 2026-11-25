import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  Clock,
  User,
  ArrowRight,
  FileText,
  AlertCircle,
  Filter,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { AuditLog, AuditLogChange } from '@inventory/shared';
import { formatErrorMessage } from '../utils/errors';

export const Audits: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | 'UPDATE' | 'CREATE'>('ALL');
  const [error, setError] = useState<string | null>(null);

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

  const filteredLogs = logs.filter((log) => {
    if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;

    if (!search) return true;
    const term = search.toLowerCase();

    const usernameMatch = log.username?.toLowerCase().includes(term);
    const userFullNameMatch = log.userFullName?.toLowerCase().includes(term);
    const actionMatch = log.action?.toLowerCase().includes(term);
    const entityTypeMatch = log.entityType?.toLowerCase().includes(term);

    const details = typeof log.details === 'object' ? log.details : null;
    const summaryMatch = details?.summary?.toLowerCase().includes(term);
    const docNoMatch = details?.docNumber?.toLowerCase().includes(term);
    const vendorMatch = details?.vendorName?.toLowerCase().includes(term);
    const reasonMatch = details?.reason?.toLowerCase().includes(term);

    return (
      usernameMatch ||
      userFullNameMatch ||
      actionMatch ||
      entityTypeMatch ||
      summaryMatch ||
      docNoMatch ||
      vendorMatch ||
      reasonMatch
    );
  });

  const totalModifications = logs.filter((l) => l.action === 'UPDATE').length;
  const staffModifications = logs.filter(
    (l) => l.userRole === 'EMPLOYEE' || (typeof l.details === 'object' && l.details?.userRole === 'EMPLOYEE')
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-full bg-gradient-to-l from-emerald-50/50 via-transparent to-transparent pointer-events-none" />

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] border border-[#86EFAC]/60 text-[#15803D] flex items-center justify-center shrink-0 shadow-lg shadow-emerald-950">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">
                  Audit Trail & Modification Ledger
                </h1>
                <span dir="rtl" className="font-urdu text-base text-[#15803D] font-bold px-2 py-0.5 rounded bg-[#EDF9EE] border border-[#BDE5BF]">
                  آڈٹ لاگ
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Permanent, immutable record of staff purchase edits, price revisions, and document updates.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadAuditLogs}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold border border-slate-300 transition-colors shadow-sm"
              title="Refresh ledger"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
              <span>Refresh</span>
            </button>

            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF] rounded-xl text-xs font-medium">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Immutable Ledger</span>
            </div>
          </div>
        </div>
      </div>

      {/* Summary KPI Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/80 shadow-sm p-4 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Total Audit Entries</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{logs.length}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF] flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 shadow-sm p-4 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Purchase Modifications</div>
            <div className="text-2xl font-bold text-amber-400 mt-1">{totalModifications}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-950/60 text-amber-400 border border-amber-800/40 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 shadow-sm p-4 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Staff User Changes</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">{staffModifications}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-200/80 shadow-sm p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by user (e.g. user_1), vendor, voucher # or details..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-700 rounded-xl text-xs text-slate-900 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto">
          <div className="flex items-center gap-1 bg-slate-50 p-1 border border-slate-200 rounded-xl text-xs">
            <button
              onClick={() => setActionFilter('ALL')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                actionFilter === 'ALL'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              All Events
            </button>
            <button
              onClick={() => setActionFilter('UPDATE')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                actionFilter === 'UPDATE'
                  ? 'bg-amber-600 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              Modifications Only
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Immutable Audit Log Cards / Feed */}
      <div className="space-y-3">
        {filteredLogs.map((log) => {
          const details = typeof log.details === 'object' ? log.details : null;
          const role = log.userRole || details?.userRole || 'USER';
          const isStaff = role === 'EMPLOYEE';
          const userName = log.username || details?.username || 'user';
          const changes = (details?.changes as AuditLogChange[]) || [];

          return (
            <div
              key={log.id}
              className="bg-white border border-slate-200/80 shadow-sm hover:border-emerald-800/40 rounded-xl p-5 shadow-sm transition-all"
            >
              {/* Top metadata line */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold ${
                      isStaff
                        ? 'bg-amber-950/80 text-amber-300 border border-amber-800/60'
                        : 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
                    }`}
                  >
                    {isStaff ? `staff: ${userName}` : `admin: ${userName}`}
                  </span>

                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                    {log.action}
                  </span>

                  {details?.docNumber && (
                    <span className="font-mono text-slate-700 font-semibold px-2 py-0.5 bg-slate-50 rounded border border-slate-200">
                      {details.docNumber}
                    </span>
                  )}

                  {details?.vendorName && (
                    <span className="text-slate-400">
                      Vendor: <strong className="text-slate-800">{details.vendorName}</strong>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-slate-500 font-mono text-[11px]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {new Date(log.createdAt).toLocaleString('en-PK', {
                      year: 'numeric',
                      month: 'short',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              </div>

              {/* Summary narrative */}
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 leading-relaxed">
                  {details?.summary || `Modified ${log.entityType} (${log.entityId})`}
                </p>

                {details?.reason && (
                  <div className="mt-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200 flex items-center gap-2">
                    <span className="text-amber-400 font-semibold shrink-0">Reason / Note:</span>
                    <span className="italic text-slate-700">{details.reason}</span>
                  </div>
                )}
              </div>

              {/* Field by field changes visual diff */}
              {changes.length > 0 && (
                <div className="mt-3.5 pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Detailed Change Breakdown:
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                    {changes.map((ch, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-50 border border-slate-200/90 rounded-lg p-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="font-medium text-slate-700 shrink-0">
                          {ch.fieldLabel}
                        </div>

                        <div className="flex items-center gap-2 font-mono text-xs overflow-hidden">
                          <span className="line-through text-rose-400/80 truncate max-w-[120px]">
                            {String(ch.before)}
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                          <span className="text-emerald-400 font-semibold truncate max-w-[120px]">
                            {String(ch.after)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredLogs.length === 0 && (
          <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl p-12 text-center text-slate-400">
            {loading ? (
              <div className="flex flex-col items-center gap-3">
                <RefreshCw className="w-8 h-8 animate-spin text-emerald-400" />
                <p className="text-xs">Loading immutable audit ledger...</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <ShieldCheck className="w-12 h-12 text-slate-600" />
                <p className="text-sm font-medium text-slate-700">No audit records found</p>
                <p className="text-xs text-slate-500 max-w-sm">
                  When staff or admin edit purchases or make adjustments, all changes will be permanently recorded here.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
