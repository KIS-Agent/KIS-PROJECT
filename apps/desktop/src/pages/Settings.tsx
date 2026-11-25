import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Database,
  Download,
  Upload,
  AlertTriangle,
  CheckCircle2,
  Server,
  HardDrive,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { formatErrorMessage } from '../utils/errors';

export const SettingsPage: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const { state: syncState, triggerSync } = useSync();

  const [deviceInfo, setDeviceInfo] = useState<any>(null);
  const [backups, setBackups] = useState<any[]>([]);
  const [apiUrl, setApiUrl] = useState('');
  const [urlSaved, setUrlSaved] = useState(false);
  const [backupLoading, setBackupLoading] = useState(false);
  const [restoreConfirmFile, setRestoreConfirmFile] = useState<any>(null);
  const [pendingWarning, setPendingWarning] = useState<number | null>(null);

  const loadData = async () => {
    if (!window.electronAPI) return;
    try {
      const [info, bList] = await Promise.all([
        window.electronAPI.getDeviceInfo(),
        isAdmin ? window.electronAPI.listBackups() : Promise.resolve([]),
      ]);
      setDeviceInfo(info);
      setBackups(bList);
      setApiUrl(info.apiUrl || syncState.apiUrl);
    } catch (err) {
      console.error('Failed to load settings:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAdmin]);

  const handleSaveApiUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.electronAPI) return;
    try {
      await window.electronAPI.setApiUrl(apiUrl.trim());
      setUrlSaved(true);
      setTimeout(() => setUrlSaved(false), 2500);
      await triggerSync();
    } catch (err: any) {
      alert(formatErrorMessage(err));
    }
  };

  const handleCreateBackup = async () => {
    if (!window.electronAPI) return;
    setBackupLoading(true);
    try {
      await window.electronAPI.createBackup();
      await loadData();
    } catch (err: any) {
      alert(formatErrorMessage(err));
    } finally {
      setBackupLoading(false);
    }
  };

  const handlePromptRestore = async (b: any) => {
    if (!window.electronAPI) return;
    try {
      const check = await window.electronAPI.canRestoreSafely();
      if (!check.safe) {
        setPendingWarning(check.pendingCount);
      } else {
        setPendingWarning(null);
      }
      setRestoreConfirmFile(b);
    } catch (err: any) {
      alert(formatErrorMessage(err));
    }
  };

  const handleConfirmRestore = async () => {
    if (!window.electronAPI || !restoreConfirmFile) return;
    try {
      await window.electronAPI.restoreBackup(restoreConfirmFile.filepath);
      alert('Database restored successfully. Application will now refresh.');
      window.location.reload();
    } catch (err: any) {
      alert(formatErrorMessage(err));
    } finally {
      setRestoreConfirmFile(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl">
        <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">Terminal Settings & Database Tooling</h1>
        <p className="text-xs text-slate-500 mt-0.5">Terminal identification, central server bindings, and backup safeguard</p>
      </div>

      {/* Terminal Identification & Server URL */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl space-y-4">
          <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
            <HardDrive className="w-4 h-4 text-sky-400" />
            <span>Terminal Hardware Profile</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-200">
              <span className="text-slate-400">Assigned Device Code:</span>
              <span className="font-mono font-bold text-sky-400">{deviceInfo?.deviceCode || syncState.deviceId}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200">
              <span className="text-slate-400">Active Operator:</span>
              <span className="text-slate-800 font-medium">{user?.fullName} ({user?.username})</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200">
              <span className="text-slate-400">Security Clearance:</span>
              <span className="font-mono font-bold text-emerald-400">{user?.role}</span>
            </div>
          </div>
        </div>

        {/* Central Server Bindings (Admin Only) */}
        {isAdmin && (
          <div className="bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
              <Server className="w-4 h-4 text-sky-400" />
              <span>Central Synchronization Endpoint</span>
            </div>

            <form onSubmit={handleSaveApiUrl} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Fastify Central API Server URL</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="http://localhost:4000"
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold"
                  >
                    Save URL
                  </button>
                </div>
              </div>
              {urlSaved && (
                <div className="text-[11px] text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Central API URL successfully updated and saved.</span>
                </div>
              )}
            </form>
          </div>
        )}
      </div>

      {/* Backup and Data Restoration (Admin Only) */}
      {isAdmin && (
        <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Database Backup & Disaster Recovery</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Create durable SQLite database snapshots and restore previous safe copies
              </p>
            </div>

            <button
              onClick={handleCreateBackup}
              disabled={backupLoading}
              className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-sm disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{backupLoading ? 'Creating Backup...' : 'Create Snapshot Backup'}</span>
            </button>
          </div>

          {/* Backup History Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                  <th className="py-2.5 px-4">Backup Filename</th>
                  <th className="py-2.5 px-4">Created Date</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4 text-right">Restore Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((b) => (
                  <tr key={b.filename} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-800">{b.filename}</td>
                    <td className="py-2.5 px-4 text-slate-400">{b.createdAt.slice(0, 19).replace('T', ' ')}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                      {(b.sizeBytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={() => handlePromptRestore(b)}
                        className="px-3 py-1 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 rounded-lg text-xs font-medium transition-colors"
                      >
                        Restore...
                      </button>
                    </td>
                  </tr>
                ))}
                {backups.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      No local backups created yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirmation & Unsynced Warning Modal */}
      {restoreConfirmFile && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg bg-white border border-slate-200/80 shadow-sm rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-base font-extrabold text-slate-900">Confirm Database Restoration</h2>
            </div>

            {pendingWarning && pendingWarning > 0 ? (
              <div className="p-4 bg-rose-950/80 border border-rose-800 rounded-xl space-y-2 text-xs text-rose-200">
                <div className="font-bold uppercase tracking-wider text-rose-700">
                  CRITICAL WARNING: Unsynchronized Operations Detected!
                </div>
                <p>
                  This terminal has <strong>{pendingWarning} pending operations</strong> in its local outbox
                  that have NOT yet been synchronized with the central PostgreSQL server.
                </p>
                <p>
                  Restoring this backup snapshot will <strong>permanently overwrite</strong> and destroy those
                  un-synchronized local transactions.
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-700">
                All local operations are synchronized. Restoring this backup will replace current local database tables
                with the snapshot taken on {restoreConfirmFile.createdAt}.
              </p>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setRestoreConfirmFile(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold"
              >
                Proceed With Restoration
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
