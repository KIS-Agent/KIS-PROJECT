import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import {
  Server,
  UserPlus,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Lock,
  User as UserIcon,
  X,
} from 'lucide-react';
import { formatErrorMessage } from '../utils/errors';

const HandSproutIcon: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Sprout stem & leaves */}
    <path
      d="M32 34C32 24 33 18 33 14"
      stroke="#166534"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path
      d="M32 24C25 24 19 19 18 11C26 11 31 16 32 24Z"
      fill="#15803D"
    />
    <path
      d="M33 21C40 21 46 16 47 8C39 8 34 13 33 21Z"
      fill="#22C55E"
    />
    {/* Hand silhouette */}
    <path
      d="M12 46C12 42 15 39 19 39H28C31 39 33 41 33 43C33 44.5 31.5 45.5 29.5 45.5H24"
      stroke="#14532D"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12 46L16 53H37C41 53 45 50 51 44C52.5 42.5 52 40 50 39.5C48 39 45.5 40.5 43 42.5L36 46H12Z"
      fill="#14532D"
    />
  </svg>
);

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
  const [serverUrl, setServerUrl] = useState(syncState.apiUrl || '');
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
    <div className="flex h-screen w-screen overflow-hidden bg-white select-none">
      {/* Left Branding Side (50%) */}
      <div className="relative hidden w-1/2 flex-col bg-white md:flex overflow-hidden border-r border-slate-200/80">
        {/* Top Green Band (~44% height) with subtle agricultural line-art pattern */}
        <div className="relative h-[44%] w-full bg-[#15803D] overflow-hidden">
          <svg
            className="absolute inset-0 h-full w-full opacity-20"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern
                id="agri-green-pattern"
                width="140"
                height="140"
                patternUnits="userSpaceOnUse"
              >
                {/* Wheat stalk */}
                <path
                  d="M25 18v44M25 26c-6-2-9-7-8-12 5 1 9 5 8 12ZM25 36c6-2 9-7 8-12-5 1-9 5-8 12ZM25 46c-6-2-9-7-8-12 5 1 9 5 8 12Z"
                  stroke="#052e16"
                  strokeWidth="1.6"
                  fill="none"
                  strokeLinecap="round"
                />
                {/* Grain sack */}
                <path
                  d="M72 24h18l-3 8h-12l-3-8Zm-3 8c-4 6-5 18-2 26 3 4 25 4 28 0 3-8 2-20-2-26H69Z"
                  stroke="#052e16"
                  strokeWidth="1.6"
                  fill="none"
                  strokeLinejoin="round"
                />
                {/* Scale */}
                <path
                  d="M116 20v30m-14-24h28m-28 0l-6 14h12l-6-14Zm28 0l-6 14h12l-6-14Zm-22 24h16"
                  stroke="#052e16"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Leaves */}
                <path
                  d="M44 96c8-10 20-12 28-6-2 10-12 18-24 16l-4-10Zm0 0l-8 10"
                  stroke="#052e16"
                  strokeWidth="1.6"
                  fill="none"
                  strokeLinecap="round"
                />
                {/* Tractor outline */}
                <path
                  d="M88 102h24v-12h-14l-4 12Zm4 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm26 2a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z"
                  stroke="#052e16"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#agri-green-pattern)" />
          </svg>
        </div>

        {/* Bottom White Band (~56% height) with faint botanical sketch pattern */}
        <div className="relative flex-1 w-full bg-white flex flex-col items-center justify-start pt-16 px-8">
          <svg
            className="absolute inset-0 h-full w-full opacity-[0.07] pointer-events-none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern
                id="agri-light-pattern"
                width="130"
                height="130"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M22 26c8-10 18-10 24-2-4 10-14 14-24 2ZM88 22c10 4 14 14 8 24-10-4-14-14-8-24ZM34 94c6-8 16-8 22 0-6 8-16 8-22 0ZM96 86a8 8 0 1 0 16 0 8 8 0 0 0-16 0Z"
                  stroke="#334155"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#agri-light-pattern)" />
          </svg>

          {/* Center White Arch / Dome overlapping the green/white seam */}
          <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-52 h-52 rounded-full bg-white flex items-center justify-center">
            <div className="w-28 h-28 rounded-3xl bg-white p-2 shadow-lg border-2 border-emerald-200/80 ring-4 ring-emerald-500/10 flex items-center justify-center overflow-hidden">
              <img src="./logo.jpg" alt="Corn Logo" className="w-full h-full object-contain" />
            </div>
          </div>

          {/* Brand Text Content */}
          <div className="relative z-10 flex flex-col items-center text-center mt-10 max-w-md">
            <h1
              dir="rtl"
              lang="ur"
              className="font-urdu text-3xl sm:text-[34px] font-bold text-[#14532D] leading-[1.85] py-1"
            >
              خالد ارشاد کمیشن ایجنٹس
            </h1>
            <h2 className="mt-1 text-base sm:text-lg font-extrabold text-[#9A5B13] tracking-wide">
              Khalid Irshad Commission Agents
            </h2>
            <p
              dir="rtl"
              lang="ur"
              className="mt-2 font-urdu text-sm sm:text-base font-medium text-slate-700 leading-[1.8]"
            >
              غلہ منڈی ، زرعی اجناس و آڑھت مینجمنٹ سسٹم
            </p>
          </div>
        </div>
      </div>

      {/* Right Login Form Side (50%) */}
      <div className="flex w-full flex-col justify-between bg-[#FAFBFA] p-8 md:w-1/2 md:p-12 overflow-y-auto">
        <div /> {/* Top Spacer */}

        {/* Form Container */}
        <div className="mx-auto w-full max-w-md">
          {/* Top Sprout Hand Logo */}
          <div className="mb-4 flex justify-center">
            <HandSproutIcon className="h-14 w-14" />
          </div>

          {/* Mobile/Small Window Fallback Brand Title */}
          <div className="md:hidden text-center mb-4">
            <h1 dir="rtl" lang="ur" className="font-urdu text-xl font-bold text-[#14532D] leading-[1.8]">
              خالد ارشاد کمیشن ایجنٹس
            </h1>
            <p className="text-xs font-bold text-[#9A5B13]">Khalid Irshad Commission Agents</p>
          </div>

          <h2 className="text-center text-2xl font-extrabold text-slate-900 tracking-tight">
            Sign In
          </h2>
          <p className="mt-1 text-center text-sm text-slate-500">
            Welcome back! Enter your details.
          </p>

          {error && (
            <div className="mt-5 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-7 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Username
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or employee"
                  className="w-full rounded-full border border-slate-200 bg-[#EBF0F2] py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-full border border-slate-200 bg-[#EBF0F2] py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-[#15803D] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#166534] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 disabled:opacity-50 transition-all"
            >
              <KeyRound className="h-4 w-4 text-emerald-100" />
              <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
            </button>
          </form>

          {/* Optional Server Config Accordion */}
          {showServerConfig && (
            <form
              onSubmit={handleSaveServerUrl}
              className="mt-5 p-3.5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-2"
            >
              <label className="block text-[11px] font-semibold text-slate-500">
                Central API Server URL
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="http://localhost:4000"
                  className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#15803D]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold"
                >
                  Save
                </button>
              </div>
              {serverSaved && (
                <div className="text-[11px] text-[#15803D] flex items-center gap-1 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" /> URL saved successfully
                </div>
              )}
            </form>
          )}
        </div>

        {/* Bottom Footer Action (Centered) */}
        <div className="mx-auto w-full max-w-md mt-8 border-t border-slate-200 pt-4 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => setShowSetup(true)}
            className="inline-flex items-center justify-center gap-2 text-sm text-slate-600 hover:text-[#15803D] font-medium transition-colors"
          >
            <UserPlus className="h-4 w-4" />
            <span>First-Run Setup</span>
          </button>

          <button
            type="button"
            onClick={() => setShowServerConfig(!showServerConfig)}
            className="inline-flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-slate-700 font-medium transition-colors"
          >
            <Server className="h-3.5 w-3.5" />
            <span>Server Settings</span>
          </button>
        </div>
      </div>

      {/* First-Run Setup Modal */}
      {showSetup && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  First-Run Administrator Setup
                </h2>
                <p className="text-xs text-slate-500">
                  Initialize this terminal and create the master administrator
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSetup(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {setupError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                {setupError}
              </div>
            )}

            <form onSubmit={handleSetup} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Trading Business Name
                </label>
                <input
                  type="text"
                  required
                  value={setupData.businessName}
                  onChange={(e) => setSetupData({ ...setupData, businessName: e.target.value })}
                  placeholder="e.g. Al-Madina Trading Co."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Admin Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={setupData.adminFullName}
                    onChange={(e) => setSetupData({ ...setupData, adminFullName: e.target.value })}
                    placeholder="e.g. Mohammad Faizan"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Admin Username
                  </label>
                  <input
                    type="text"
                    required
                    value={setupData.adminUsername}
                    onChange={(e) => setSetupData({ ...setupData, adminUsername: e.target.value })}
                    placeholder="admin"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Master Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={setupData.adminPassword}
                  onChange={(e) => setSetupData({ ...setupData, adminPassword: e.target.value })}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Terminal Device Code
                  </label>
                  <input
                    type="text"
                    required
                    value={setupData.initialDeviceCode}
                    onChange={(e) =>
                      setSetupData({ ...setupData, initialDeviceCode: e.target.value })
                    }
                    placeholder="PC01"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Device Name / Location
                  </label>
                  <input
                    type="text"
                    required
                    value={setupData.initialDeviceName}
                    onChange={(e) =>
                      setSetupData({ ...setupData, initialDeviceName: e.target.value })
                    }
                    placeholder="Counter 1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#15803D]"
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
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-sm"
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
