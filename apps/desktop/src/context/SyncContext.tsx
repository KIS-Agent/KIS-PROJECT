import React, { createContext, useContext, useState, useEffect } from 'react';

export type SyncStatusType =
  | 'ONLINE_SYNCED'
  | 'OFFLINE'
  | 'SYNCING'
  | 'PENDING'
  | 'CONFLICT'
  | 'AUTH_REQUIRED'
  | 'REVOKED';

export interface SyncState {
  status: SyncStatusType;
  lastSyncAt?: string;
  pendingCount: number;
  openConflictCount: number;
  apiUrl: string;
  deviceId: string;
  lastError?: string;
}

interface SyncContextType {
  state: SyncState;
  triggerSync: () => Promise<void>;
}

const defaultState: SyncState = {
  status: 'OFFLINE',
  pendingCount: 0,
  openConflictCount: 0,
  apiUrl: '',
  deviceId: 'PC01',
};

const SyncContext = createContext<SyncContextType | undefined>(undefined);

export const SyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<SyncState>(defaultState);

  useEffect(() => {
    if (!window.electronAPI) return;

    window.electronAPI.getSyncStatus().then(setState).catch(console.error);

    const unsubscribe = window.electronAPI.onSyncStatusChange((newState) => {
      setState(newState);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const triggerSync = async () => {
    if (!window.electronAPI) return;
    const res = await window.electronAPI.triggerSync();
    setState(res);
  };

  return (
    <SyncContext.Provider value={{ state, triggerSync }}>
      {children}
    </SyncContext.Provider>
  );
};

export const useSync = () => {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSync must be used within a SyncProvider');
  }
  return context;
};
