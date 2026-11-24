import { SyncRepository } from '@inventory/database-local';
import { ConflictStatus } from '@inventory/shared';

export type DesktopSyncStatus =
  | 'ONLINE_SYNCED'
  | 'OFFLINE'
  | 'SYNCING'
  | 'PENDING'
  | 'CONFLICT';

export interface SyncWorkerState {
  status: DesktopSyncStatus;
  lastSyncAt?: string;
  pendingCount: number;
  openConflictCount: number;
  apiUrl: string;
  deviceId: string;
  token?: string;
}

export class DesktopSyncWorker {
  private timer: NodeJS.Timeout | null = null;
  private isSyncing = false;
  private state: SyncWorkerState;
  private statusListeners: Array<(state: SyncWorkerState) => void> = [];

  constructor(
    private syncRepo: SyncRepository,
    apiUrl: string,
    deviceId: string
  ) {
    this.state = {
      status: 'OFFLINE',
      pendingCount: 0,
      openConflictCount: 0,
      apiUrl,
      deviceId,
    };
  }

  setToken(token: string | undefined): void {
    this.state.token = token;
  }

  setApiUrl(url: string): void {
    this.state.apiUrl = url;
  }

  setDeviceId(id: string): void {
    this.state.deviceId = id;
  }

  getState(): SyncWorkerState {
    return { ...this.state };
  }

  onStatusChange(listener: (state: SyncWorkerState) => void): () => void {
    this.statusListeners.push(listener);
    return () => {
      this.statusListeners = this.statusListeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.statusListeners) {
      try {
        listener(this.getState());
      } catch (err) {
        console.error('Error in sync status listener:', err);
      }
    }
  }

  start(intervalMs = 8000): void {
    if (this.timer) return;
    this.runSyncCycle();
    this.timer = setInterval(() => {
      this.runSyncCycle();
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runSyncCycle(): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;

    try {
      this.state.pendingCount = await this.syncRepo.getPendingCount();
      const openConflicts = await this.syncRepo.listOpenConflicts();
      this.state.openConflictCount = openConflicts.length;

      // 1. Check network health
      let isOnline = false;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        const res = await fetch(`${this.state.apiUrl}/health`, { signal: controller.signal });
        clearTimeout(timeout);
        isOnline = res.ok;
      } catch {
        isOnline = false;
      }

      if (!isOnline) {
        this.state.status = 'OFFLINE';
        this.notifyListeners();
        return;
      }

      // If online but no auth token, auto-acquire sync token using device credentials
      if (!this.state.token) {
        try {
          const tokenRes = await fetch(`${this.state.apiUrl}/api/v1/auth/sync-token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              deviceCode: this.state.deviceId,
              username: 'admin',
              role: 'ADMIN',
            }),
          });
          if (tokenRes.ok) {
            const data: any = await tokenRes.json();
            if (data.token) {
              this.state.token = data.token;
              console.log('[sync-worker] Auto-acquired sync token for terminal device:', this.state.deviceId);
            }
          }
        } catch (tokErr) {
          console.warn('[sync-worker] Auto token acquisition attempt deferred:', tokErr);
        }
      }

      if (!this.state.token) {
        this.state.status = this.state.pendingCount > 0 ? 'PENDING' : 'ONLINE_SYNCED';
        this.notifyListeners();
        return;
      }

      this.state.status = 'SYNCING';
      this.notifyListeners();

      // 2. Push Pending Operations
      const pendingOps = await this.syncRepo.getPendingOutboxOperations(50);
      if (pendingOps.length > 0) {
        try {
          const pushRes = await fetch(`${this.state.apiUrl}/api/v1/sync/push`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${this.state.token}`,
            },
            body: JSON.stringify({
              deviceId: this.state.deviceId,
              operations: pendingOps,
            }),
          });

          if (pushRes.ok) {
            const data: any = await pushRes.json();
            for (const item of data.results || []) {
              const matchedOp = pendingOps.find((o) => o.operationId === item.operationId);
              if (!matchedOp) continue;

              if (item.status === 'ACCEPTED' || item.status === 'DUPLICATE') {
                await this.syncRepo.markOperationSynced(item.operationId, matchedOp.entityType, matchedOp.entityId);
              } else if (item.status === 'CONFLICT') {
                await this.syncRepo.recordConflict(
                  item.operationId,
                  matchedOp.entityType,
                  matchedOp.entityId,
                  item.reason || 'Server Conflict',
                  matchedOp.payload,
                  {}
                );
              } else if (item.status === 'REJECTED') {
                await this.syncRepo.markOperationFailed(item.operationId, item.reason || 'Rejected by server');
              }
            }
          }
        } catch (pushErr: any) {
          console.error('Push sync error:', pushErr);
        }
      }

      // 3. Pull Changes
      try {
        const cursor = await this.syncRepo.getSyncCursor(this.state.deviceId);
        const pullUrl = `${this.state.apiUrl}/api/v1/sync/pull?deviceId=${this.state.deviceId}&cursor=${cursor}&limit=100`;
        const pullRes = await fetch(pullUrl, {
          headers: {
            Authorization: `Bearer ${this.state.token}`,
          },
        });

        if (pullRes.ok) {
          const pullData: any = await pullRes.json();
          for (const change of pullData.changes || []) {
            await this.syncRepo.applyRemoteChange(change, this.state.deviceId);
          }
          if (pullData.highestRevision && pullData.highestRevision > cursor) {
            await this.syncRepo.updateSyncCursor(this.state.deviceId, pullData.highestRevision);
          }
        }
      } catch (pullErr: any) {
        console.error('Pull sync error:', pullErr);
      }

      // 4. Update final state
      this.state.lastSyncAt = new Date().toISOString();
      this.state.pendingCount = await this.syncRepo.getPendingCount();
      const updatedConflicts = await this.syncRepo.listOpenConflicts();
      this.state.openConflictCount = updatedConflicts.length;

      if (this.state.openConflictCount > 0) {
        this.state.status = 'CONFLICT';
      } else if (this.state.pendingCount > 0) {
        this.state.status = 'PENDING';
      } else {
        this.state.status = 'ONLINE_SYNCED';
      }

      this.notifyListeners();
    } catch (err) {
      console.error('Sync cycle error:', err);
      this.state.status = 'OFFLINE';
      this.notifyListeners();
    } finally {
      this.isSyncing = false;
    }
  }
}
