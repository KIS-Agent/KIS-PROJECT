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
          <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-xs font-medium">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>Pending ({syncState.pendingCount})</span>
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
          <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-600 border border-slate-200 rounded-full text-xs font-medium">
            <WifiOff className="w-3.5 h-3.5 text-slate-500" />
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
    <div className="flex h-screen bg-[#F4F7F4] text-slate-900 overflow-hidden font-sans">
      {/* Sidebar - Light Sage Green with Emerald Border */}
      <aside className="w-[300px] bg-[#EBF5E8] border-r-4 border-[#166534] flex flex-col justify-between select-none shrink-0 shadow-lg z-20">
        <div>
          {/* Logo Brand Header */}
          <div className="p-4 border-b border-emerald-900/10 bg-[#E2EFE0]/60 flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-white p-1 shadow-md border border-emerald-600/30 flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-emerald-500/20">
              <img src="/logo.jpg" alt="Corn Logo" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0 flex-1 overflow-visible">
              <div
                dir="rtl"
                className="font-urdu text-[18px] font-bold text-[#14532D] leading-relaxed whitespace-nowrap drop-shadow-sm py-0.5"
              >
                خالد ارشاد کمیشن ایجنٹس
              </div>
              <div className="text-[11px] font-bold text-[#15803D] whitespace-nowrap tracking-tight">
                Khalid Irshad Commission Agents
              </div>
              <div dir="rtl" className="text-[10px] font-medium text-[#166534] mt-0.5 font-urdu">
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
                        ? 'bg-[#CBE9B8] text-[#14532D] font-bold border border-[#A6D88E]/80 shadow-emerald-900/10'
                        : 'text-slate-700 hover:text-[#14532D] hover:bg-[#DDEED8]/70'
                    }`
                  }
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0 text-[#15803D]" />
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
        <div className="p-3.5 border-t border-emerald-900/10 bg-[#E2EFE0]/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-[#15803D] text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-sm">
                {user?.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="overflow-hidden">
                <div className="text-xs font-semibold text-slate-800 truncate">{user?.fullName}</div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC]/60">
                    {user?.role}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">{syncState.deviceId}</span>
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-slate-200/60 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area - Light White */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top App Header */}
        <header className="h-16 px-6 bg-white border-b border-slate-200 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-white p-0.5 border border-emerald-600/30 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
              <img src="/logo.jpg" alt="Logo" className="w-full h-full object-contain" />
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
    </div>
  );
};
