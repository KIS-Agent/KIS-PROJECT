import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User, UserRole } from '@inventory/shared';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  backendReady: boolean;
  login: (credentials: any) => Promise<User>;
  logout: () => Promise<void>;
  setupFirstRun: (input: any) => Promise<User>;
  refreshUser: () => Promise<void>;
  isAdmin: boolean;
  isEmployee: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendReady, setBackendReady] = useState(false);

  useEffect(() => {
    if (!window.electronAPI) {
      // Running in a regular browser (no Electron preload)
      console.warn('electronAPI not available — running outside Electron.');
      setLoading(false);
      return;
    }

    // Listen for backend:ready from main process
    window.electronAPI.onBackendReady(() => {
      console.log('Backend is ready, checking auth...');
      setBackendReady(true);
    });

    // Also try immediately — backend may already be initialized
    // (e.g. on production builds where init is fast)
    const tryCheckAuth = async () => {
      try {
        const current = await window.electronAPI.getCurrentUser();
        setUser(current);
        setBackendReady(true);
      } catch (err: any) {
        // IPC handler not registered yet — wait for backend:ready event
        console.log('Waiting for backend initialization...');
      } finally {
        setLoading(false);
      }
    };

    // Small delay to give main process time to register IPC handlers
    const timer = setTimeout(tryCheckAuth, 500);
    return () => clearTimeout(timer);
  }, []);

  // When backendReady fires, re-check auth
  useEffect(() => {
    if (!backendReady || !window.electronAPI) return;

    async function checkAuth() {
      try {
        const current = await window.electronAPI.getCurrentUser();
        setUser(current);
      } catch (err) {
        console.error('Failed to get current user:', err);
      } finally {
        setLoading(false);
      }
    }
    checkAuth();
  }, [backendReady]);

  const ensureAPI = useCallback(() => {
    if (!window.electronAPI) {
      throw new Error(
        'Desktop bridge not available. Please make sure you are running the app inside Electron (not a regular browser). ' +
        'If you launched "pnpm --filter @inventory/desktop dev", wait for the Electron window to open.'
      );
    }
  }, []);

  const login = async (credentials: any) => {
    ensureAPI();
    const loggedInUser = await window.electronAPI.login(credentials);
    setUser(loggedInUser);
    return loggedInUser;
  };

  const logout = async () => {
    if (!window.electronAPI) return;
    await window.electronAPI.logout();
    setUser(null);
  };

  const setupFirstRun = async (input: any) => {
    ensureAPI();
    const admin = await window.electronAPI.setupFirstRun(input);
    setUser(admin);
    return admin;
  };

  const refreshUser = async () => {
    if (!window.electronAPI) return;
    try {
      const current = await window.electronAPI.getCurrentUser();
      setUser(current);
    } catch (err) {
      console.error('Failed to refresh current user:', err);
    }
  };

  const isAdmin = user?.role === UserRole.ADMIN;
  const isEmployee = user?.role === UserRole.EMPLOYEE;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        backendReady,
        login,
        logout,
        setupFirstRun,
        refreshUser,
        isAdmin,
        isEmployee,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
