import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '@inventory/shared';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (credentials: any) => Promise<User>;
  logout: () => Promise<void>;
  setupFirstRun: (input: any) => Promise<User>;
  isAdmin: boolean;
  isEmployee: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkAuth() {
      try {
        if (window.electronAPI) {
          const current = await window.electronAPI.getCurrentUser();
          setUser(current);
        }
      } catch (err) {
        console.error('Failed to get current user:', err);
      } finally {
        setLoading(false);
      }
    }
    checkAuth();
  }, []);

  const login = async (credentials: any) => {
    const loggedInUser = await window.electronAPI.login(credentials);
    setUser(loggedInUser);
    return loggedInUser;
  };

  const logout = async () => {
    await window.electronAPI.logout();
    setUser(null);
  };

  const setupFirstRun = async (input: any) => {
    const admin = await window.electronAPI.setupFirstRun(input);
    setUser(admin);
    return admin;
  };

  const isAdmin = user?.role === UserRole.ADMIN;
  const isEmployee = user?.role === UserRole.EMPLOYEE;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        setupFirstRun,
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
