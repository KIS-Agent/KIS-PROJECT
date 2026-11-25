import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  GitCompare,
  ArrowRight,
} from 'lucide-react';
import { SyncConflict, ConflictStatus } from '@inventory/shared';
import { formatErrorMessage } from '../utils/errors';

export const Conflicts: React.FC = () => {
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const loadConflicts = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const list = await window.electronAPI.listConflicts();
      setConflicts(list);
    } catch (err) {
      console.error('Failed to load conflicts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConflicts();
  }, []);

  const handleResolve = async (conflictId: string, status: ConflictStatus) => {
    if (!window.electronAPI) return;
    setResolvingId(conflictId);
    try {
      await window.electronAPI.resolveConflict(conflictId, status);
      await loadConflicts();
    } catch (err: any) {
      alert(formatErrorMessage(err));
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">Sync Conflict Resolution</h1>
          <p className="text-xs text-slate-500 mt-0.5">Explicit conflict resolution policies for distributed trading data</p>
        </div>

        <button
          onClick={loadConflicts}
          className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 shadow-sm rounded-xl text-xs font-semibold transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Conflicts</span>
        </button>
      </div>

      {/* Conflict List */}
      <div className="space-y-4">
        {conflicts.map((c) => (
          <div
            key={c.id}
            className="bg-white border border-slate-200/80 shadow-sm rounded-2xl p-5 shadow-sm space-y-4"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Conflict on {c.entityType.toUpperCase()}: <span className="font-mono text-sky-400">{c.entityId}</span>
                  </h3>
                  <p className="text-xs text-rose-700 mt-0.5">{c.conflictReason}</p>
                </div>
              </div>

              <span className="text-[10px] text-slate-500 font-mono">
                Logged at: {c.createdAt.slice(0, 16).replace('T', ' ')}
              </span>
            </div>

            {/* Comparison Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="text-slate-400 font-bold mb-2">Local Terminal Payload:</div>
                <pre className="text-slate-800 overflow-x-auto text-[11px] max-h-36">
                  {JSON.stringify(c.localPayload, null, 2)}
                </pre>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="text-slate-400 font-bold mb-2">Central Server Payload:</div>
                <pre className="text-slate-800 overflow-x-auto text-[11px] max-h-36">
                  {JSON.stringify(c.remotePayload, null, 2)}
                </pre>
              </div>
            </div>

            {/* Resolution Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              <button
                disabled={resolvingId === c.id}
                onClick={() => handleResolve(c.id, ConflictStatus.RESOLVED_REMOTE)}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200 transition-colors"
              >
                Accept Server Version
              </button>
              <button
                disabled={resolvingId === c.id}
                onClick={() => handleResolve(c.id, ConflictStatus.RESOLVED_LOCAL)}
                className="px-4 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg text-xs font-semibold shadow transition-colors"
              >
                Accept Local Version
              </button>
            </div>
          </div>
        ))}

        {conflicts.length === 0 && (
          <div className="py-16 text-center bg-white border border-slate-200/80 shadow-sm rounded-2xl p-6">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
            <h3 className="text-sm font-extrabold text-slate-900">No Open Synchronization Conflicts</h3>
            <p className="text-xs text-slate-500 mt-1">
              All transactions are reconciled with central PostgreSQL and local SQLite.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
