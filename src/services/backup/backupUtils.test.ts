import { describe, expect, it } from "vitest";
import {
  BACKUP_STALE_MS,
  extractFileName,
  formatBackupFilename,
  getBackupStaleness,
} from "./backupUtils";

describe("backupUtils", () => {
  it("formats local default backup filename", () => {
    const d = new Date(2026, 11, 7, 14, 5, 0);
    expect(formatBackupFilename(d)).toBe("bujo-backup-2026-12-07.db");
  });

  it("marks missing or invalid timestamps as never backed up and stale", () => {
    expect(getBackupStaleness(null)).toEqual({
      neverBackedUp: true,
      isStale: true,
      label: "Never backed up",
      ageLabel: null,
    });

    expect(getBackupStaleness("not-a-date")).toEqual({
      neverBackedUp: true,
      isStale: true,
      label: "Never backed up",
      ageLabel: null,
    });
  });

  it("detects fresh vs >7 days stale backup timestamps", () => {
    const now = Date.UTC(2026, 11, 7, 12, 0, 0);
    const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000).toISOString();
    const fresh = getBackupStaleness(twoHoursAgo, now);
    expect(fresh.neverBackedUp).toBe(false);
    expect(fresh.isStale).toBe(false);
    expect(fresh.ageLabel).toBe("2h ago");

    const eightDaysAgo = new Date(
      now - BACKUP_STALE_MS - 24 * 60 * 60 * 1000
    ).toISOString();
    const stale = getBackupStaleness(eightDaysAgo, now);
    expect(stale.neverBackedUp).toBe(false);
    expect(stale.isStale).toBe(true);
    expect(stale.ageLabel).toBe("8d ago");
  });

  it("extracts basename across Windows and POSIX separators", () => {
    expect(extractFileName("C:\\Users\\sumit\\Backups\\bujo-backup-2026-12-07.db")).toBe(
      "bujo-backup-2026-12-07.db"
    );
    expect(extractFileName("/tmp/bujo-backup.db")).toBe("bujo-backup.db");
    expect(extractFileName("plain.db")).toBe("plain.db");
  });
});
