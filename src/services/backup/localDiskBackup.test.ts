import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock, saveMock, openMock, setSettingMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  saveMock: vi.fn(),
  openMock: vi.fn(),
  setSettingMock: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: invokeMock,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: saveMock,
  open: openMock,
}));

vi.mock("../../db/repositories/settingsRepo", () => ({
  setSetting: setSettingMock,
}));

import {
  LAST_LOCAL_BACKUP_KEY,
  LocalDiskBackupProvider,
} from "./localDiskBackup";

describe("LocalDiskBackupProvider", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    saveMock.mockReset();
    openMock.mockReset();
    setSettingMock.mockReset();
    (globalThis as { window?: unknown }).window = {
      __TAURI_INTERNALS__: {},
    };
  });

  it("exports snapshot via save dialog and persists last_local_backup_at", async () => {
    saveMock.mockResolvedValueOnce("C:\\Backups\\bujo-backup-2026-12-07.db");
    invokeMock.mockResolvedValueOnce(undefined);
    setSettingMock.mockResolvedValueOnce(undefined);

    const provider = new LocalDiskBackupProvider();
    const result = await provider.exportBackup();

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [{ name: "SQLite Database", extensions: ["db"] }],
      })
    );
    expect(invokeMock).toHaveBeenCalledWith("export_database_snapshot", {
      destPath: "C:\\Backups\\bujo-backup-2026-12-07.db",
    });
    expect(setSettingMock).toHaveBeenCalledWith(
      LAST_LOCAL_BACKUP_KEY,
      expect.any(String)
    );
    expect(result.success).toBe(true);
    expect(result.destination).toBe("C:\\Backups\\bujo-backup-2026-12-07.db");
  });

  it("returns cancelled without error when user dismisses save dialog", async () => {
    saveMock.mockResolvedValueOnce(null);

    const provider = new LocalDiskBackupProvider();
    const result = await provider.exportBackup();

    expect(result.success).toBe(false);
    expect(result.cancelled).toBe(true);
    expect(invokeMock).not.toHaveBeenCalled();
    expect(setSettingMock).not.toHaveBeenCalled();
  });

  it("restores selected snapshot and propagates backend validation failures", async () => {
    invokeMock.mockResolvedValueOnce("C:\\AppData\\backups\\pre-restore.db");
    const provider = new LocalDiskBackupProvider();
    const okResult = await provider.restoreBackup("C:\\Backups\\valid.db");

    expect(invokeMock).toHaveBeenCalledWith("restore_database_snapshot", {
      srcPath: "C:\\Backups\\valid.db",
    });
    expect(okResult.success).toBe(true);
    expect(okResult.destination).toBe("C:\\AppData\\backups\\pre-restore.db");

    invokeMock.mockRejectedValueOnce(
      "Selected file is not a valid BuJo backup (missing tables: entries)."
    );
    const badResult = await provider.restoreBackup("C:\\Backups\\notes.txt");
    expect(badResult.success).toBe(false);
    expect(badResult.error).toContain("missing tables: entries");
  });
});
