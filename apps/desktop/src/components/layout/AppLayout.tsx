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
    { to: '/inventory', icon: Boxes, label: 'Inventory' },
    { to: '/expenses', icon: ReceiptIndianRupee, label: 'Dukan Expenses' },
    { to: '/cashbook', icon: BookOpen, label: 'Cashbook' },
    { to: '/reports', icon: BarChart3, label: 'Reports' },
    { to: '/employees', icon: UserCog, label: 'Employees' },
    { to: '/conflicts', icon: AlertTriangle, label: 'Sync Conflicts', count: syncState.openConflictCount },
    { to: '/settings', icon: Settings, label: 'Settings & Backup' },
  ];

  const employeeNavItems: NavItem[] = [
    { to: '/purchases', icon: ShoppingCart, label: 'Buying (Purchases)' },
    { to: '/settings', icon: Settings, label: 'Account' },
  ];

  const navItems = isAdmin ? adminNavItems : employeeNavItems;

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900/90 border-r border-slate-800/80 flex flex-col justify-between select-none">
        <div>
          {/* Logo Brand Header */}
          <div className="h-16 flex items-center gap-3 px-5 border-b border-slate-800/80 bg-slate-900">
            <div className="w-9 h-9 rounded-lg bg-sky-600 flex items-center justify-center font-bold text-white shadow-lg shadow-sky-900/50">
              ET
            </div>
            <div>
              <div className="font-bold text-sm tracking-wide text-white">ENTERPRISE TRADE</div>
              <div className="text-[10px] text-sky-400 font-mono tracking-wider">OFFLINE-FIRST POS</div>
            </div>
          </div>

          {/* Nav links */}
          <nav className="p-3 space-y-1 overflow-y-auto max-h-[calc(100vh-140px)]">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-sky-600/20 text-sky-400 border border-sky-500/30'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                    }`
                  }
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.count && item.count > 0 ? (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-900 text-rose-300">
                      {item.count}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer User Info */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-900/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300 shrink-0">
                {user?.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="overflow-hidden">
                <div className="text-xs font-medium text-slate-200 truncate">{user?.fullName}</div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold bg-slate-800 text-slate-300">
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
        <header className="h-16 px-6 bg-slate-900/60 border-b border-slate-800/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Terminal: <span className="text-slate-200 font-mono">{syncState.deviceId}</span>
            </div>
          </div>

          {/* Sync status & Actions */}
          <div className="flex items-center gap-3">
            {getSyncBadge()}
            <button
              onClick={() => triggerSync()}
              title="Trigger Sync Now"
              className="p-1.5 text-slate-400 hover:text-sky-400 rounded-lg hover:bg-slate-800 border border-slate-700/60 transition-colors"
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
