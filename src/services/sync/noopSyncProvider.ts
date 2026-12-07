import type { SyncProvider, SyncResult, SyncStatus } from "./types";

export class NoopSyncProvider implements SyncProvider {
  readonly id = "noop-offline";
  private currentStatus: SyncStatus = "offline";
  private listeners = new Set<(status: SyncStatus) => void>();

  get status(): SyncStatus {
    return this.currentStatus;
  }

  async syncNow(): Promise<SyncResult> {
    return {
      success: true,
      timestamp: new Date().toISOString(),
    };
  }

  onStatusChange(listener: (status: SyncStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.currentStatus);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const syncProvider: SyncProvider = new NoopSyncProvider();
