import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import {
  LayoutDashboard,
  ShoppingCart,
  Users,
  CreditCard,
  TrendingUp,
  UserCheck,
  Receipt,
  Boxes,
  ReceiptIndianRupee,
  BookOpen,
  BarChart3,
  UserCog,
  AlertTriangle,
  Settings,
  LogOut,
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react';

interface NavItem {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  count?: number;
}

export const AppLayout: React.FC = () => {
  const { user, logout, isAdmin } = useAuth();
  const { state: syncState, triggerSync } = useSync();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const getSyncBadge = () => {
    switch (syncState.status) {
      case 'ONLINE_SYNCED':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-950/80 text-emerald-400 border border-emerald-800/60 rounded-full text-xs font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Online & Synced</span>
          </div>
        );
      case 'SYNCING':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 bg-sky-950/80 text-sky-400 border border-sky-800/60 rounded-full text-xs font-medium">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
            <span>Syncing...</span>
          </div>
        );
      case 'PENDING':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-950/80 text-amber-400 border border-amber-800/60 rounded-full text-xs font-medium">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>Pending ({syncState.pendingCount})</span>
          </div>
        );
      case 'CONFLICT':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 bg-rose-950/80 text-rose-400 border border-rose-800/60 rounded-full text-xs font-medium animate-pulse">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
            <span>Conflicts ({syncState.openConflictCount})</span>
          </div>
        );
      case 'OFFLINE':
      default:
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-800 text-slate-400 border border-slate-700 rounded-full text-xs font-medium">
            <WifiOff className="w-3.5 h-3.5 text-slate-400" />
            <span>Offline</span>
          </div>
        );
    }
  };

  const adminNavItems: NavItem[] = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/purchases', icon: ShoppingCart, label: 'Buying (Purchases)' },
    { to: '/vendors', icon: Users, label: 'Vendors' },
    { to: '/vendor-payments', icon: CreditCard, label: 'Vendor Payments' },
    { to: '/sales', icon: TrendingUp, label: 'Selling (Sales)' },
    { to: '/customers', icon: UserCheck, label: 'Customers' },
    { to: '/customer-receipts', icon: Receipt, label: 'Customer Receipts' },
    { to: '/inventory', icon: Boxes, label: 'Products & Inventory' },
    { to: '/expenses', icon: ReceiptIndianRupee, label: 'Dukan Expenses' },
    { to: '/cashbook', icon: BookOpen, label: 'Cashbook' },
    { to: '/reports', icon: BarChart3, label: 'Reports' },
    { to: '/employees', icon: UserCog, label: 'Employees' },
    { to: '/audits', icon: ShieldCheck, label: 'Audit Trail (آڈٹ لاگ)' },
    { to: '/conflicts', icon: AlertTriangle, label: 'Sync Conflicts', count: syncState.openConflictCount },
    { to: '/settings', icon: Settings, label: 'Settings & Backup' },
  ];

  const employeeNavItems: NavItem[] = [
    { to: '/purchases', icon: ShoppingCart, label: 'Buying (Purchases)' },
    { to: '/audits', icon: ShieldCheck, label: 'Audit Trail (آڈٹ لاگ)' },
    { to: '/settings', icon: Settings, label: 'Account' },
  ];

  const navItems = isAdmin ? adminNavItems : employeeNavItems;

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Sidebar */}
      <aside className="w-[320px] bg-slate-900 border-r border-emerald-950/60 flex flex-col justify-between select-none shrink-0 shadow-2xl z-20">
        <div>
          {/* Logo Brand Header */}
          <div className="p-4 border-b border-emerald-900/40 bg-gradient-to-b from-emerald-950/70 via-emerald-950/40 to-slate-900 flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-white p-1 shadow-lg shadow-emerald-950/90 flex items-center justify-center shrink-0 border border-emerald-500/40 overflow-hidden ring-2 ring-emerald-500/20">
              <img src="/logo.jpg" alt="Corn Logo" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0 flex-1 overflow-visible">
              <div
                dir="rtl"
                className="font-urdu text-[18px] font-bold text-emerald-300 leading-relaxed whitespace-nowrap drop-shadow-sm py-0.5"
              >
                خالد ارشاد کمیشن ایجنٹس
              </div>
              <div className="text-[11px] font-bold text-amber-400 whitespace-nowrap tracking-tight">
                Khalid Irshad Commission Agents
              </div>
              <div dir="rtl" className="text-[10px] font-medium text-emerald-400/80 mt-0.5 font-urdu">
                غلہ منڈی و کمیشن شاپ
              </div>
            </div>
          </div>

          {/* Nav links */}
          <nav className="p-3 space-y-1.5 overflow-y-auto max-h-[calc(100vh-170px)]">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all shadow-sm ${
                      isActive
                        ? 'bg-emerald-800/40 text-emerald-300 border border-emerald-500/40 shadow-emerald-950/40 ring-1 ring-emerald-500/20'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                    }`
                  }
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>{item.label}</span>
                  </div>
                  {item.count && item.count > 0 ? (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-slate-950 shadow-sm font-mono">
                      {item.count}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer User Info */}
        <div className="p-3.5 border-t border-emerald-950/60 bg-emerald-950/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-emerald-900/60 border border-emerald-600/40 flex items-center justify-center text-xs font-bold text-emerald-300 shrink-0">
                {user?.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="overflow-hidden">
                <div className="text-xs font-medium text-slate-200 truncate">{user?.fullName}</div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold bg-emerald-950 text-emerald-400 border border-emerald-800/40">
                    {user?.role}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">{syncState.deviceId}</span>
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top App Header */}
        <header className="h-16 px-6 bg-slate-900/90 border-b border-emerald-950/60 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-white p-0.5 border border-emerald-500/40 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
              <img src="/logo.jpg" alt="Logo" className="w-full h-full object-contain" />
            </div>
            <div className="flex items-baseline gap-2.5">
              <span dir="rtl" className="font-urdu font-bold text-xl text-emerald-300 drop-shadow-sm leading-normal">
                خالد ارشاد کمیشن ایجنٹس
              </span>
              <span className="text-xs text-amber-400 font-semibold hidden sm:inline">
                • غلہ منڈی و کمیشن شاپ
              </span>
            </div>
          </div>

          {/* Sync status & Actions */}
          <div className="flex items-center gap-3">
            <div className="text-[11px] font-mono text-slate-400 hidden md:block">
              Terminal: <span className="text-emerald-400 font-bold">{syncState.deviceId}</span>
            </div>
            {getSyncBadge()}
            <button
              onClick={() => triggerSync()}
              title="Trigger Sync Now"
              className="p-2 text-slate-400 hover:text-emerald-300 hover:border-emerald-600/60 rounded-xl hover:bg-emerald-950/40 border border-slate-800 transition-all shadow-sm"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 overflow-y-auto p-6 bg-slate-950">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
