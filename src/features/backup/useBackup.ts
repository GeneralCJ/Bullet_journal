import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import { getSetting } from "../../db/repositories/settingsRepo";
import { extractFileName, getBackupStaleness } from "../../services/backup/backupUtils";
import {
  LAST_LOCAL_BACKUP_KEY,
  localDiskBackupProvider,
  pickLocalBackupFile,
} from "../../services/backup/localDiskBackup";
import { syncProvider } from "../../services/sync/noopSyncProvider";
import type { SyncStatus } from "../../services/sync/types";

export interface SavedToastState {
  message: string;
  fileName: string;
}

export function useBackup() {
  const [lastLocalBackupAt, setLastLocalBackupAt] = useState<string | null>(
    null
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(syncProvider.status);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [savedToast, setSavedToast] = useState<SavedToastState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingRestorePath, setPendingRestorePath] = useState<string | null>(
    null
  );
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const loadBackupMeta = useCallback(async () => {
    try {
      const value = await getSetting(LAST_LOCAL_BACKUP_KEY);
      setLastLocalBackupAt(value);
    } catch (err) {
      console.error("Failed to load last_local_backup_at:", err);
    }
  }, []);

  useEffect(() => {
    void loadBackupMeta();
  }, [loadBackupMeta]);

  useDbSubscription(["settings"], () => {
    void loadBackupMeta();
  });

  useEffect(() => {
    return syncProvider.onStatusChange(setSyncStatus);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const staleness = useMemo(
    () => getBackupStaleness(lastLocalBackupAt),
    [lastLocalBackupAt]
  );

  const showSavedToast = useCallback((fileName: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setSavedToast({ message: "Saved", fileName });
    toastTimerRef.current = window.setTimeout(() => {
      setSavedToast(null);
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  const exportLocalBackup = useCallback(async () => {
    if (exporting || restoring) return;
    setExporting(true);
    setErrorMessage(null);
    setSavedToast(null);

    try {
      const result = await localDiskBackupProvider.exportBackup();
      if (result.cancelled) {
        return;
      }
      if (!result.success) {
        setErrorMessage(result.error ?? "Could not export local backup.");
        return;
      }

      setLastLocalBackupAt(result.timestamp);
      showSavedToast(extractFileName(result.destination));
    } finally {
      setExporting(false);
    }
  }, [exporting, restoring, showSavedToast]);

  const startLocalRestore = useCallback(async () => {
    if (exporting || restoring) return false;
    setErrorMessage(null);
    setRestoreError(null);

    try {
      const selected = await pickLocalBackupFile();
      if (!selected) return false;
      setPendingRestorePath(selected);
      return true;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not open backup picker."
      );
      return false;
    }
  }, [exporting, restoring]);

  const cancelRestore = useCallback(() => {
    if (restoring) return;
    setPendingRestorePath(null);
    setRestoreError(null);
  }, [restoring]);

  const confirmRestore = useCallback(async () => {
    if (!pendingRestorePath || restoring) return;
    setRestoring(true);
    setRestoreError(null);

    try {
      const result =
        await localDiskBackupProvider.restoreBackup(pendingRestorePath);
      if (!result.success) {
        setRestoreError(result.error ?? "Failed to restore selected backup.");
        setRestoring(false);
        return;
      }

      setPendingRestorePath(null);
      window.location.reload();
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : "Failed to restore backup."
      );
      setRestoring(false);
    }
  }, [pendingRestorePath, restoring]);

  return {
    staleness,
    syncStatus,
    exporting,
    restoring,
    savedToast,
    errorMessage,
    pendingRestorePath,
    restoreError,
    exportLocalBackup,
    startLocalRestore,
    cancelRestore,
    confirmRestore,
  };
}
