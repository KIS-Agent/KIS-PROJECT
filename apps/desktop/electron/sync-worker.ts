import { SyncRepository } from '@inventory/database-local';

export type DesktopSyncStatus =
  | 'ONLINE_SYNCED'
  | 'OFFLINE'
  | 'SYNCING'
  | 'PENDING'
  | 'CONFLICT'
  | 'AUTH_REQUIRED'
  | 'REVOKED';

export interface SyncWorkerState {
  status: DesktopSyncStatus;
  lastSyncAt?: string;
  pendingCount: number;
  openConflictCount: number;
  apiUrl: string;
  deviceId: string;
  token?: string;
  lastError?: string;
}

export class DesktopSyncWorker {
  private timer: NodeJS.Timeout | null = null;
  private soonTimer: NodeJS.Timeout | null = null;
  private isSyncing = false;
  private consecutiveFailures = 0;
  private state: SyncWorkerState;
  private statusListeners: Array<(state: SyncWorkerState) => void> = [];

  constructor(
    private syncRepo: SyncRepository,
    apiUrl: string,
    deviceId: string,
    initialToken?: string
  ) {
    this.state = {
      status: 'OFFLINE',
      pendingCount: 0,
      openConflictCount: 0,
      apiUrl,
      deviceId,
      token: initialToken,
    };
  }

  setToken(token: string | undefined): void {
    this.state.token = token;
    if (!token) {
      this.state.status = 'AUTH_REQUIRED';
      this.notifyListeners();
    }
  }

  setApiUrl(url: string): void {
    this.state.apiUrl = url.trim().replace(/\/+$/, '');
    this.consecutiveFailures = 0;
    this.state.lastError = undefined;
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

  start(intervalMs = 10000): void {
    if (this.timer) return;
    this.runSyncCycle();
    this.timer = setInterval(() => {
      if (this.consecutiveFailures > 2) {
        const skipFactor = Math.min(6, this.consecutiveFailures - 1);
        if (Math.random() > 1 / skipFactor) return;
      }
      this.runSyncCycle();
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.soonTimer) {
      clearTimeout(this.soonTimer);
      this.soonTimer = null;
    }
  }

  scheduleSyncSoon(delayMs = 350): void {
    if (this.soonTimer) clearTimeout(this.soonTimer);
    this.soonTimer = setTimeout(() => {
      this.soonTimer = null;
      this.runSyncCycle().catch(() => {});
    }, delayMs);
  }

  async runSyncCycle(): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;

    try {
      this.state.pendingCount = await this.syncRepo.getPendingCount();
      const openConflicts = await this.syncRepo.listOpenConflicts();
      this.state.openConflictCount = openConflicts.length;

      if (!this.state.apiUrl) {
        this.state.status = this.state.pendingCount > 0 ? 'PENDING' : 'OFFLINE';
        this.state.lastError = 'Central API URL not configured';
        this.notifyListeners();
        return;
      }

      // 1. Check network & API health
      let isOnline = false;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(`${this.state.apiUrl}/health`, { signal: controller.signal });
        clearTimeout(timeout);
        isOnline = res.ok;
      } catch {
        isOnline = false;
      }

      if (!isOnline) {
        this.consecutiveFailures++;
        this.state.status = 'OFFLINE';
        this.notifyListeners();
        return;
      }

      if (!this.state.token) {
        this.state.status = 'AUTH_REQUIRED';
        this.state.lastError = 'Sign in with your account to synchronize';
        this.notifyListeners();
        return;
      }

      this.state.status = 'SYNCING';
      this.state.lastError = undefined;
      this.notifyListeners();

      // 2. Push Pending Operations (in batches until drained or error)
      let pushMore = true;
      while (pushMore) {
        const pendingOps = await this.syncRepo.getPendingOutboxOperations(50);
        if (pendingOps.length === 0) break;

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

        if (pushRes.status === 401) {
          this.state.status = 'AUTH_REQUIRED';
          this.state.lastError = 'Session expired. Please sign in again.';
          this.notifyListeners();
          return;
        }
        if (pushRes.status === 403) {
          this.state.status = 'REVOKED';
          this.state.lastError = 'This device has been revoked by an administrator.';
          this.notifyListeners();
          return;
        }
        if (!pushRes.ok) {
          throw new Error(`Push failed with status ${pushRes.status}`);
        }

        const data: any = await pushRes.json();
        let anyFailed = false;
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
            anyFailed = true;
            await this.syncRepo.markOperationFailed(item.operationId, item.reason || 'Rejected by server');
          }
        }

        if (anyFailed || pendingOps.length < 50) {
          pushMore = false;
        }
      }

      // 3. Incremental Pull Changes (loop while hasMore is true)
      let hasMore = true;
      let pages = 0;
      while (hasMore && pages < 25) {
        pages++;
        const cursor = await this.syncRepo.getSyncCursor(this.state.deviceId);
        const pullUrl = `${this.state.apiUrl}/api/v1/sync/pull?deviceId=${encodeURIComponent(this.state.deviceId)}&cursor=${cursor}&limit=100`;
        const pullRes = await fetch(pullUrl, {
          headers: {
            Authorization: `Bearer ${this.state.token}`,
          },
        });

        if (pullRes.status === 401) {
          this.state.status = 'AUTH_REQUIRED';
          this.state.lastError = 'Session expired. Please sign in again.';
          this.notifyListeners();
          return;
        }
        if (pullRes.status === 403) {
          this.state.status = 'REVOKED';
          this.state.lastError = 'This device has been revoked by an administrator.';
          this.notifyListeners();
          return;
        }
        if (!pullRes.ok) {
          throw new Error(`Pull failed with status ${pullRes.status}`);
        }

        const pullData: any = await pullRes.json();
        for (const change of pullData.changes || []) {
          await this.syncRepo.applyRemoteChange(change, this.state.deviceId);
        }
        if (pullData.highestRevision && pullData.highestRevision > cursor) {
          await this.syncRepo.updateSyncCursor(this.state.deviceId, pullData.highestRevision);
        }
        hasMore = Boolean(pullData.hasMore);
      }

      // 4. Update final state
      this.consecutiveFailures = 0;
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
    } catch (err: any) {
      this.consecutiveFailures++;
      console.error('Sync cycle error:', err);
      this.state.lastError = err?.message || 'Sync failed';
      this.state.status = 'OFFLINE';
      this.notifyListeners();
    } finally {
      this.isSyncing = false;
    }
  }
}
