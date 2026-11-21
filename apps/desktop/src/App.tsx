import React from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SyncProvider } from './context/SyncContext';
import { AppLayout } from './components/layout/AppLayout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Purchases } from './pages/Purchases';
import { Vendors } from './pages/Vendors';
import { VendorPayments } from './pages/VendorPayments';
import { Sales } from './pages/Sales';
import { Customers } from './pages/Customers';
import { CustomerReceipts } from './pages/CustomerReceipts';
import { Inventory } from './pages/Inventory';
import { Expenses } from './pages/Expenses';
import { Cashbook } from './pages/Cashbook';
import { Reports } from './pages/Reports';
import { Employees } from './pages/Employees';
import { Audits } from './pages/Audits';
import { Conflicts } from './pages/Conflicts';
import { SettingsPage } from './pages/Settings';
import { UserRole } from '@inventory/shared';

// In Electron packaged builds, HashRouter is most reliable with file:// URLs
const RouterComponent = HashRouter;

const ProtectedRoute: React.FC<{ children: React.ReactNode; adminOnly?: boolean }> = ({
  children,
  adminOnly = false,
}) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-xs font-mono">
        Loading system environment...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && user.role !== UserRole.ADMIN) {
    return <Navigate to="/purchases" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <RouterComponent>
      <AuthProvider>
        <SyncProvider>
          <Routes>
            <Route path="/login" element={<Login />} />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route
                index
                element={
                  <ProtectedRoute adminOnly>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route path="purchases" element={<Purchases />} />
              <Route
                path="vendors"
                element={
                  <ProtectedRoute adminOnly>
                    <Vendors />
                  </ProtectedRoute>
                }
              />
              <Route
                path="vendor-payments"
                element={
                  <ProtectedRoute adminOnly>
                    <VendorPayments />
                  </ProtectedRoute>
                }
              />
              <Route
                path="sales"
                element={
                  <ProtectedRoute adminOnly>
                    <Sales />
                  </ProtectedRoute>
                }
              />
              <Route
                path="customers"
                element={
                  <ProtectedRoute adminOnly>
                    <Customers />
                  </ProtectedRoute>
                }
              />
              <Route
                path="customer-receipts"
                element={
                  <ProtectedRoute adminOnly>
                    <CustomerReceipts />
                  </ProtectedRoute>
                }
              />
              <Route
                path="inventory"
                element={
                  <ProtectedRoute adminOnly>
                    <Inventory />
                  </ProtectedRoute>
                }
              />
              <Route
                path="expenses"
                element={
                  <ProtectedRoute adminOnly>
                    <Expenses />
                  </ProtectedRoute>
                }
              />
              <Route
                path="cashbook"
                element={
                  <ProtectedRoute adminOnly>
                    <Cashbook />
                  </ProtectedRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <ProtectedRoute adminOnly>
                    <Reports />
                  </ProtectedRoute>
                }
              />
              <Route
                path="employees"
                element={
                  <ProtectedRoute adminOnly>
                    <Employees />
                  </ProtectedRoute>
                }
              />
              <Route
                path="conflicts"
                element={
                  <ProtectedRoute adminOnly>
                    <Conflicts />
                  </ProtectedRoute>
                }
              />
              <Route path="audits" element={<Audits />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SyncProvider>
      </AuthProvider>
    </RouterComponent>
  );
};
