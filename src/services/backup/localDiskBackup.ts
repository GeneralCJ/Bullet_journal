import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { setSetting } from "../../db/repositories/settingsRepo";
import { formatBackupFilename } from "./backupUtils";
import type { BackupProvider, BackupResult } from "./types";

export const LAST_LOCAL_BACKUP_KEY = "last_local_backup_at";

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function toErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return "Unexpected backup error.";
}

export async function pickLocalBackupFile(): Promise<string | null> {
  if (!isTauriRuntime()) {
    throw new Error("Local backup restore requires the desktop Tauri app.");
  }

  const selected = await open({
    title: "Restore Bullet Journal Backup",
    multiple: false,
    directory: false,
    filters: [
      { name: "SQLite Database", extensions: ["db", "sqlite", "sqlite3"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });

  if (Array.isArray(selected)) {
    return selected[0] ?? null;
  }
  return selected ?? null;
}

export class LocalDiskBackupProvider implements BackupProvider {
  readonly id = "local-disk";
  readonly label = "Local File (.db)";

  async exportBackup(): Promise<BackupResult> {
    const timestamp = new Date().toISOString();
    if (!isTauriRuntime()) {
      return {
        success: false,
        timestamp,
        destination: "",
        error: "Local backup export requires the desktop Tauri app.",
      };
    }

    try {
      const destPath = await save({
        title: "Export Local Backup (.db)",
        defaultPath: formatBackupFilename(),
        filters: [{ name: "SQLite Database", extensions: ["db"] }],
      });

      if (!destPath) {
        return {
          success: false,
          timestamp,
          destination: "",
          cancelled: true,
        };
      }

      await invoke("export_database_snapshot", { destPath });
      const completedAt = new Date().toISOString();
      await setSetting(LAST_LOCAL_BACKUP_KEY, completedAt);

      return {
        success: true,
        timestamp: completedAt,
        destination: destPath,
      };
    } catch (err) {
      return {
        success: false,
        timestamp,
        destination: "",
        error: toErrorMessage(err),
      };
    }
  }

  async restoreBackup(srcPathOverride?: string): Promise<BackupResult> {
    const timestamp = new Date().toISOString();
    if (!isTauriRuntime()) {
      return {
        success: false,
        timestamp,
        destination: "",
        error: "Local backup restore requires the desktop Tauri app.",
      };
    }

    try {
      const srcPath = srcPathOverride ?? (await pickLocalBackupFile());
      if (!srcPath) {
        return {
          success: false,
          timestamp,
          destination: "",
          cancelled: true,
        };
      }

      const safetyCopyPath = await invoke<string>("restore_database_snapshot", {
        srcPath,
      });

      return {
        success: true,
        timestamp: new Date().toISOString(),
        destination: safetyCopyPath,
      };
    } catch (err) {
      return {
        success: false,
        timestamp,
        destination: srcPathOverride ?? "",
        error: toErrorMessage(err),
      };
    }
  }
}

export const localDiskBackupProvider = new LocalDiskBackupProvider();
