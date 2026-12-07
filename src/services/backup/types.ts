export interface BackupResult {
  success: boolean;
  timestamp: string;
  destination: string;
  cancelled?: boolean;
  error?: string;
}

export interface CloudRevision {
  id: string;
  modifiedTime: string;
  sizeBytes?: number;
}

export interface BackupProvider {
  readonly id: string;
  readonly label: string;
  exportBackup(): Promise<BackupResult>;
  restoreBackup(revisionId?: string): Promise<BackupResult>;
  listRevisions?(): Promise<CloudRevision[]>;
}
