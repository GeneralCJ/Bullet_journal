import { toLocalDateKey } from "../../shared/dateUtils";

export const BACKUP_STALE_MS = 7 * 24 * 60 * 60 * 1000;

export interface BackupStalenessInfo {
  neverBackedUp: boolean;
  isStale: boolean;
  label: string;
  ageLabel: string | null;
}

export function formatBackupFilename(date: Date = new Date()): string {
  return `bujo-backup-${toLocalDateKey(date)}.db`;
}

export function formatBackupTimestamp(timestampMs: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestampMs));
}

export function getBackupStaleness(
  lastBackupIso: string | null,
  nowMs: number = Date.now()
): BackupStalenessInfo {
  if (!lastBackupIso) {
    return {
      neverBackedUp: true,
      isStale: true,
      label: "Never backed up",
      ageLabel: null,
    };
  }

  const parsedMs = Date.parse(lastBackupIso);
  if (Number.isNaN(parsedMs)) {
    return {
      neverBackedUp: true,
      isStale: true,
      label: "Never backed up",
      ageLabel: null,
    };
  }

  const ageMs = Math.max(0, nowMs - parsedMs);
  const days = Math.floor(ageMs / (24 * 60 * 60 * 1000));
  const hours = Math.floor(ageMs / (60 * 60 * 1000));

  const ageLabel =
    days >= 1 ? `${days}d ago` : hours >= 1 ? `${hours}h ago` : "just now";

  return {
    neverBackedUp: false,
    isStale: ageMs > BACKUP_STALE_MS,
    label: formatBackupTimestamp(parsedMs),
    ageLabel,
  };
}

export function extractFileName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/");
  return idx >= 0 ? normalized.slice(idx + 1) : normalized;
}
