export type SyncStatus = "offline" | "syncing" | "synced" | "error";

export interface SyncResult {
  success: boolean;
  timestamp: string;
  error?: string;
}

export interface SyncProvider {
  readonly id: string;
  readonly status: SyncStatus;
  syncNow(): Promise<SyncResult>;
  onStatusChange(listener: (status: SyncStatus) => void): () => void;
}
