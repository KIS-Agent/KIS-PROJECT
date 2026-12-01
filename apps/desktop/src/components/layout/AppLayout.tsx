import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import {
  LayoutDashboard,
  ShoppingCart,
  TrendingUp,
  Boxes,
  BookOpen,
  ShieldCheck,
  ChevronDown,
  LogOut,
  RefreshCw,
  WifiOff,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Circle,
  Settings,
} from 'lucide-react';

export const AppLayout: React.FC = () => {
  const { user, logout, isAdmin } = useAuth();
  const { state: syncState, triggerSync } = useSync();
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname;
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Track accordion/dropdown expanded state
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    purchases: currentPath.startsWith('/purchases') || currentPath.startsWith('/vendors') || currentPath.startsWith('/vendor-payments'),
    sales: currentPath.startsWith('/sales') || currentPath.startsWith('/customers') || currentPath.startsWith('/customer-receipts'),
    finance: currentPath.startsWith('/cashbook') || currentPath.startsWith('/expenses') || currentPath.startsWith('/reports'),
    management: currentPath.startsWith('/employees') || currentPath.startsWith('/audits') || currentPath.startsWith('/conflicts') || currentPath.startsWith('/settings'),
  });

  // Automatically keep group open if current route matches
  useEffect(() => {
    if (currentPath.startsWith('/purchases') || currentPath.startsWith('/vendors') || currentPath.startsWith('/vendor-payments')) {
      setOpenGroups((prev) => ({ ...prev, purchases: true }));
    } else if (currentPath.startsWith('/sales') || currentPath.startsWith('/customers') || currentPath.startsWith('/customer-receipts')) {
      setOpenGroups((prev) => ({ ...prev, sales: true }));
    } else if (currentPath.startsWith('/cashbook') || currentPath.startsWith('/expenses') || currentPath.startsWith('/reports')) {
      setOpenGroups((prev) => ({ ...prev, finance: true }));
    } else if (currentPath.startsWith('/employees') || currentPath.startsWith('/audits') || currentPath.startsWith('/conflicts') || currentPath.startsWith('/settings')) {
      setOpenGroups((prev) => ({ ...prev, management: true }));
    }
  }, [currentPath]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const getSyncBadge = () => {
    switch (syncState.status) {
      case 'ONLINE_SYNCED':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF] rounded-full text-xs font-semibold shadow-sm">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Online & Synced</span>
          </div>
        );
      case 'SYNCING':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 bg-sky-50 text-sky-700 border border-sky-200 rounded-full text-xs font-medium">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-600" />
            <span>Syncing...</span>
          </div>
        );
      case 'PENDING':
        return (
          <div
            title={syncState.lastError || 'Waiting to synchronize pending changes'}
            className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-xs font-medium"
          >
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>Pending ({syncState.pendingCount})</span>
          </div>
        );
      case 'AUTH_REQUIRED':
        return (
          <div
            title={syncState.lastError || 'Sign in online to synchronize'}
            className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-xs font-medium"
          >
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>Sign in to Sync{syncState.pendingCount > 0 ? ` (${syncState.pendingCount})` : ''}</span>
          </div>
        );
      case 'REVOKED':
        return (
          <div
            title={syncState.lastError || 'Device access revoked by administrator'}
            className="flex items-center gap-1.5 px-3 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-full text-xs font-medium"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            <span>Device Revoked</span>
          </div>
        );
      case 'CONFLICT':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-full text-xs font-medium animate-pulse">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            <span>Conflicts ({syncState.openConflictCount})</span>
          </div>
        );
      case 'OFFLINE':
      default:
        return (
          <div
            title={syncState.lastError || 'Central server unreachable'}
            className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-600 border border-slate-200 rounded-full text-xs font-medium"
          >
            <WifiOff className="w-3.5 h-3.5 text-slate-500" />
            <span>Offline{syncState.pendingCount > 0 ? ` (${syncState.pendingCount})` : ''}</span>
          </div>
        );
    }
  };

  // Check if a path is active
  const isPathActive = (to: string) => {
    if (to === '/') return currentPath === '/';
    return currentPath.startsWith(to);
  };

  return (
    <div className="flex h-screen bg-[#F4F7F4] text-slate-900 overflow-hidden font-sans">
      {/* Sleek, Adjusted Sidebar - Light Sage Green with Emerald Border */}
      <aside className="w-[260px] bg-[#EBF5E8] border-r-4 border-[#166534] flex flex-col justify-between select-none shrink-0 shadow-lg z-20">
        <div className="flex flex-col min-h-0 overflow-hidden">
          {/* Logo Brand Header */}
          <div className="px-3 py-3.5 border-b border-emerald-900/10 bg-[#E2EFE0]/70 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white p-1 shadow-sm border border-emerald-600/30 flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-emerald-500/20">
              <img src="./logo.jpg" alt="Corn Logo" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0 flex-1">
              <div
                dir="rtl"
                lang="ur"
                className="font-urdu text-[15px] font-bold text-[#14532D] leading-[1.85] py-0.5 whitespace-nowrap"
              >
                خالد ارشاد کمیشن ایجنٹس
              </div>
              <div className="text-[10px] font-bold text-[#15803D] whitespace-nowrap tracking-tight leading-snug">
                Khalid Irshad Commission Agents
              </div>
              <div
                dir="rtl"
                lang="ur"
                className="text-[10px] font-medium text-[#166534] font-urdu leading-[1.75] pt-0.5"
              >
                غلہ منڈی و کمیشن شاپ
              </div>
            </div>
          </div>

          {/* Navigation Links - Packed & Combined into Dropdowns */}
          <nav className="p-2.5 space-y-1 overflow-y-auto flex-1">
            {/* 1. Dashboard (Standalone) */}
            {isAdmin && (
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all ${
                    isActive
                      ? 'light-beam-active shadow-sm'
                      : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-semibold'
                  }`
                }
              >
                <div className="flex items-center gap-2.5">
                  <LayoutDashboard className="w-4 h-4 shrink-0 text-[#15803D]" />
                  <span>Dashboard</span>
                </div>
              </NavLink>
            )}

            {/* Admin Groupings */}
            {isAdmin ? (
              <>
                {/* 2. Purchases Group (خریداری) */}
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleGroup('purchases')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      openGroups.purchases || ['/purchases', '/vendors', '/vendor-payments'].some(isPathActive)
                        ? 'text-[#14532D] bg-[#E2EFE0]/60'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ShoppingCart className="w-4 h-4 text-[#15803D] shrink-0" />
                      <span>Purchases (خریداری)</span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                        openGroups.purchases ? 'rotate-180 text-[#15803D]' : ''
                      }`}
                    />
                  </button>

                  {openGroups.purchases && (
                    <div className="pl-6 pr-1 space-y-1 pt-0.5 pb-1 border-l-2 border-emerald-600/30 ml-4">
                      <NavLink
                        to="/purchases"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Purchase Bills</span>
                      </NavLink>
                      <NavLink
                        to="/vendors"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Suppliers (بیوپاری)</span>
                      </NavLink>
                      <NavLink
                        to="/vendor-payments"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Supplier Payments</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 3. Sales Group (فروخت) */}
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleGroup('sales')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      openGroups.sales || ['/sales', '/customers', '/customer-receipts'].some(isPathActive)
                        ? 'text-[#14532D] bg-[#E2EFE0]/60'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <TrendingUp className="w-4 h-4 text-[#15803D] shrink-0" />
                      <span>Sales (فروخت)</span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                        openGroups.sales ? 'rotate-180 text-[#15803D]' : ''
                      }`}
                    />
                  </button>

                  {openGroups.sales && (
                    <div className="pl-6 pr-1 space-y-1 pt-0.5 pb-1 border-l-2 border-emerald-600/30 ml-4">
                      <NavLink
                        to="/sales"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Sales Invoices</span>
                      </NavLink>
                      <NavLink
                        to="/customers"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Customers (گاہک)</span>
                      </NavLink>
                      <NavLink
                        to="/customer-receipts"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Customer Receipts</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 4. Products & Stock (Standalone) */}
                <NavLink
                  to="/inventory"
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all ${
                      isActive
                        ? 'light-beam-active shadow-sm'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-semibold'
                    }`
                  }
                >
                  <div className="flex items-center gap-2.5">
                    <Boxes className="w-4 h-4 shrink-0 text-[#15803D]" />
                    <span>Stock & Products</span>
                  </div>
                </NavLink>

                {/* 5. Finance & Accounts Group */}
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleGroup('finance')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      openGroups.finance || ['/cashbook', '/expenses', '/reports'].some(isPathActive)
                        ? 'text-[#14532D] bg-[#E2EFE0]/60'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <BookOpen className="w-4 h-4 text-[#15803D] shrink-0" />
                      <span>Accounts & Expenses</span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                        openGroups.finance ? 'rotate-180 text-[#15803D]' : ''
                      }`}
                    />
                  </button>

                  {openGroups.finance && (
                    <div className="pl-6 pr-1 space-y-1 pt-0.5 pb-1 border-l-2 border-emerald-600/30 ml-4">
                      <NavLink
                        to="/cashbook"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Daily Cashbook (روکڑ)</span>
                      </NavLink>
                      <NavLink
                        to="/expenses"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Shop Expenses</span>
                      </NavLink>
                      <NavLink
                        to="/reports"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Profit & Reports</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 6. Management & System Group */}
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleGroup('management')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      openGroups.management || ['/employees', '/audits', '/conflicts', '/settings'].some(isPathActive)
                        ? 'text-[#14532D] bg-[#E2EFE0]/60'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
                      <span>Management</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {syncState.openConflictCount > 0 && (
                        <span className="px-1.5 py-0.2 text-[9px] font-bold rounded-full bg-rose-500 text-white font-mono">
                          {syncState.openConflictCount}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                          openGroups.management ? 'rotate-180 text-[#15803D]' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {openGroups.management && (
                    <div className="pl-6 pr-1 space-y-1 pt-0.5 pb-1 border-l-2 border-emerald-600/30 ml-4">
                      <NavLink
                        to="/employees"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Staff & Passwords (یوزرز و پاس ورڈ)</span>
                      </NavLink>
                      <NavLink
                        to="/audits"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Audit Trail (آڈٹ لاگ)</span>
                      </NavLink>
                      <NavLink
                        to="/conflicts"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Sync Conflicts</span>
                        {syncState.openConflictCount > 0 && (
                          <span className="px-1.5 py-0.2 text-[9px] font-bold rounded-full bg-rose-500 text-white font-mono">
                            {syncState.openConflictCount}
                          </span>
                        )}
                      </NavLink>
                      <NavLink
                        to="/settings"
                        className={({ isActive }) =>
                          `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isActive
                              ? 'light-beam-active'
                              : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-medium'
                          }`
                        }
                      >
                        <span>Settings & Backup</span>
                      </NavLink>
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Employee Mode Navigation */
              <div className="space-y-1">
                <NavLink
                  to="/purchases"
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all ${
                      isActive
                        ? 'light-beam-active shadow-sm'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-semibold'
                    }`
                  }
                >
                  <div className="flex items-center gap-2.5">
                    <ShoppingCart className="w-4 h-4 shrink-0 text-[#15803D]" />
                    <span>Purchase Bills</span>
                  </div>
                </NavLink>

                <NavLink
                  to="/audits"
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all ${
                      isActive
                        ? 'light-beam-active shadow-sm'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-semibold'
                    }`
                  }
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-[#15803D]" />
                    <span>Audit Trail (آڈٹ لاگ)</span>
                  </div>
                </NavLink>

                <NavLink
                  to="/settings"
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all ${
                      isActive
                        ? 'light-beam-active shadow-sm'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70 font-semibold'
                    }`
                  }
                >
                  <div className="flex items-center gap-2.5">
                    <Settings className="w-4 h-4 shrink-0 text-[#15803D]" />
                    <span>Account Settings</span>
                  </div>
                </NavLink>
              </div>
            )}
          </nav>
        </div>

        {/* Sidebar Footer User Info */}
        <div className="p-3 border-t border-emerald-900/10 bg-[#E2EFE0]/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-[#15803D] text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-sm">
                {user?.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="overflow-hidden">
                <div className="text-xs font-bold text-slate-900 truncate">{user?.fullName}</div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] px-1.5 py-0.2 rounded font-mono font-bold bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC]/60">
                    {user?.role}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">{syncState.deviceId}</span>
                </div>
              </div>
            </div>
            <div className="relative group">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(true)}
                aria-label="Sign Out"
                title="Sign Out"
                className="p-2 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-all"
              >
                <LogOut className="w-4 h-4" />
              </button>
              <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-0 bottom-full mb-2 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold whitespace-nowrap shadow-md z-50">
                Sign Out (لاگ آؤٹ)
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area - Light White */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top App Header */}
        <header className="h-16 px-6 bg-white border-b border-slate-200 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-white p-0.5 border border-emerald-600/30 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
              <img src="./logo.jpg" alt="Logo" className="w-full h-full object-contain" />
            </div>
            <div className="flex items-baseline gap-2.5">
              <span dir="rtl" className="font-urdu font-bold text-xl text-[#14532D] drop-shadow-sm leading-normal">
                خالد ارشاد کمیشن ایجنٹس
              </span>
              <span className="text-xs text-[#B45309] font-semibold hidden sm:inline">
                • غلہ منڈی و کمیشن شاپ
              </span>
            </div>
          </div>

          {/* Sync status & Actions */}
          <div className="flex items-center gap-3">
            <div className="text-[11px] font-mono text-slate-500 hidden md:block">
              Terminal: <span className="text-[#15803D] font-bold">{syncState.deviceId}</span>
            </div>
            {getSyncBadge()}
            <button
              onClick={() => triggerSync()}
              title="Trigger Sync Now"
              className="p-2 text-slate-600 hover:text-[#15803D] hover:border-emerald-500/60 rounded-xl hover:bg-emerald-50 border border-slate-200 transition-all shadow-sm"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 overflow-y-auto p-6 bg-[#F4F7F4]">
          <Outlet />
        </main>
      </div>

      {/* Sign Out Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm bg-white border border-slate-200/90 rounded-2xl shadow-xl p-6 text-xs">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 text-rose-600">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Sign Out</h3>
                <p className="text-[11px] text-slate-500">End your current terminal session</p>
              </div>
            </div>

            <p className="text-slate-700 leading-relaxed mb-5">
              Are you sure you want to sign out of{' '}
              <strong className="text-slate-900">{user?.fullName}</strong> ({user?.role})?
            </p>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowLogoutConfirm(false);
                  await handleLogout();
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold shadow-xs transition-colors"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
