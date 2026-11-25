import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { Shield, Server, UserPlus, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatErrorMessage } from '../utils/errors';

export const Login: React.FC = () => {
  const { login, setupFirstRun } = useAuth();
  const { state: syncState } = useSync();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // First-run setup modal state
  const [showSetup, setShowSetup] = useState(false);
  const [setupData, setSetupData] = useState({
    businessName: 'خالد ارشاد کمیشن ایجنٹس',
    adminUsername: '',
    adminFullName: '',
    adminPassword: '',
    initialDeviceCode: 'PC01',
    initialDeviceName: 'Main Counter PC',
  });
  const [setupError, setSetupError] = useState<string | null>(null);

  // Server URL config state
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrl, setServerUrl] = useState(syncState.apiUrl || 'http://localhost:4000');
  const [serverSaved, setServerSaved] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await login({ username, password });
      navigate('/');
    } catch (err: any) {
      setError(formatErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    setLoading(true);

    try {
      await setupFirstRun(setupData);
      setShowSetup(false);
      navigate('/');
    } catch (err: any) {
      setSetupError(formatErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveServerUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (window.electronAPI) {
      await window.electronAPI.setApiUrl(serverUrl);
      setServerSaved(true);
      setTimeout(() => setServerSaved(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F4] flex flex-col justify-center items-center p-4 select-none">
      <div className="w-full max-w-md bg-white border border-slate-200/80 rounded-2xl shadow-xl overflow-hidden p-8">
        {/* Brand Icon & Heading */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-3xl bg-white border-2 border-emerald-500/40 p-1.5 mb-3 shadow-lg shadow-emerald-950/10 ring-4 ring-emerald-500/10 overflow-hidden">
            <img src="/logo.jpg" alt="Corn Logo" className="w-full h-full object-contain" />
          </div>
          <h1 dir="rtl" className="text-2xl font-bold text-[#14532D] tracking-wide font-urdu leading-normal drop-shadow-sm py-1">
            خالد ارشاد کمیشن ایجنٹس
          </h1>
          <p className="text-xs font-bold text-[#B45309] tracking-wide">
            Khalid Irshad Commission Agents
          </p>
          <p dir="rtl" className="text-[11px] text-[#166534] mt-1 font-medium font-urdu leading-relaxed">
            غلہ منڈی، زرعی اجناس و آڑھت مینجمنٹ سسٹم
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. admin or employee"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:bg-white focus:ring-1 focus:ring-emerald-600 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:bg-white focus:ring-1 focus:ring-emerald-600 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-sm font-semibold tracking-wide transition-all shadow-md shadow-emerald-950/20 disabled:opacity-50 mt-2 flex items-center justify-center gap-2"
          >
            <KeyRound className="w-4 h-4 text-amber-300" />
            <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
          </button>
        </form>

        {/* Footer Actions: First Run & Server URL config */}
        <div className="mt-8 pt-6 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <button
            type="button"
            onClick={() => setShowSetup(true)}
            className="hover:text-[#15803D] flex items-center gap-1.5 transition-colors font-medium"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>First-Run Setup</span>
          </button>

          <button
            type="button"
            onClick={() => setShowServerConfig(!showServerConfig)}
            className="hover:text-[#15803D] flex items-center gap-1.5 transition-colors font-medium"
          >
            <Server className="w-3.5 h-3.5" />
            <span>Server Settings</span>
          </button>
        </div>

        {/* Server Config Accordion */}
        {showServerConfig && (
          <form onSubmit={handleSaveServerUrl} className="mt-4 p-3 bg-slate-50 border border-slate-800 rounded-xl space-y-2">
            <label className="block text-[11px] font-medium text-slate-400">Central API Server URL</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="http://localhost:4000"
                className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold"
              >
                Save
              </button>
            </div>
            {serverSaved && (
              <div className="text-[11px] text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> URL saved successfully
              </div>
            )}
          </form>
        )}
      </div>

      {/* First-Run Setup Modal */}
      {showSetup && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
              <div>
                <h2 className="text-base font-bold text-white">First-Run Administrator Setup</h2>
                <p className="text-xs text-slate-400">Initialize this terminal and create the master administrator</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSetup(false)}
                className="text-slate-400 hover:text-slate-200 text-sm font-semibold"
              >
                ✕
              </button>
            </div>

            {setupError && (
              <div className="mb-4 p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-300">
                {setupError}
              </div>
            )}

            <form onSubmit={handleSetup} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Trading Business Name</label>
                <input
                  type="text"
                  required
                  value={setupData.businessName}
                  onChange={(e) => setSetupData({ ...setupData, businessName: e.target.value })}
                  placeholder="e.g. Al-Madina Trading Co."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Admin Full Name</label>
                  <input
                    type="text"
                    required
                    value={setupData.adminFullName}
                    onChange={(e) => setSetupData({ ...setupData, adminFullName: e.target.value })}
                    placeholder="e.g. Mohammad Faizan"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Admin Username</label>
                  <input
                    type="text"
                    required
                    value={setupData.adminUsername}
                    onChange={(e) => setSetupData({ ...setupData, adminUsername: e.target.value })}
                    placeholder="admin"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Master Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={setupData.adminPassword}
                  onChange={(e) => setSetupData({ ...setupData, adminPassword: e.target.value })}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-slate-300 mb-1">Terminal Device Code</label>
                  <input
                    type="text"
                    required
                    value={setupData.initialDeviceCode}
                    onChange={(e) => setSetupData({ ...setupData, initialDeviceCode: e.target.value })}
                    placeholder="PC01"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Device Name / Location</label>
                  <input
                    type="text"
                    required
                    value={setupData.initialDeviceName}
                    onChange={(e) => setSetupData({ ...setupData, initialDeviceName: e.target.value })}
                    placeholder="Counter 1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSetup(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium shadow-md shadow-emerald-950/80 ring-1 ring-emerald-400/30"
                >
                  {loading ? 'Initializing...' : 'Complete First-Run Setup'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
