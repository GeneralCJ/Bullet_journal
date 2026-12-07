import type { ReactNode } from "react";
import { Check, Cloud, Download, Loader2, RotateCcw } from "lucide-react";
import type { BackupStalenessInfo } from "../../services/backup/backupUtils";
import type { SyncStatus } from "../../services/sync/types";
import type { SavedToastState } from "./useBackup";

interface BackupPopoverProps {
  open: boolean;
  staleness: BackupStalenessInfo;
  syncStatus: SyncStatus;
  exporting: boolean;
  restoring: boolean;
  savedToast: SavedToastState | null;
  errorMessage: string | null;
  onExportLocal: () => void;
  onStartRestore: () => void;
  cloudSlot?: ReactNode;
}

export function BackupPopover({
  open,
  staleness,
  syncStatus,
  exporting,
  restoring,
  savedToast,
  errorMessage,
  onExportLocal,
  onStartRestore,
  cloudSlot,
}: BackupPopoverProps) {
  if (!open) return null;

  const busy = exporting || restoring;

  return (
    <div
      role="dialog"
      aria-label="Backup and Restore"
      className="absolute right-0 top-full z-40 mt-2 w-80 rounded-lg border p-4 shadow-lg"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule-strong)",
      }}
    >
      {/* Local Backup Section */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3
              className="font-serif text-base font-semibold"
              style={{ color: "var(--ink-primary)" }}
            >
              Local Backup
            </h3>
            <p
              className="mt-0.5 text-xs"
              style={{
                color: staleness.isStale
                  ? "var(--ink-red-deep)"
                  : "var(--ink-secondary)",
              }}
            >
              {staleness.neverBackedUp ? (
                "Never backed up"
              ) : (
                <>
                  Last:{" "}
                  <span className="font-mono">{staleness.label}</span>
                  {staleness.ageLabel && (
                    <span className="ml-1 font-mono opacity-80">
                      ({staleness.ageLabel})
                    </span>
                  )}
                </>
              )}
            </p>
          </div>

          {savedToast && (
            <span
              role="status"
              className="inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-medium"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--ink-green-deep)",
                color: "var(--ink-green-deep)",
              }}
            >
              <Check className="h-3 w-3" />
              {savedToast.message}
            </span>
          )}
        </div>

        {savedToast && (
          <p
            className="truncate font-mono text-[11px]"
            title={savedToast.fileName}
            style={{ color: "var(--ink-muted)" }}
          >
            {savedToast.fileName}
          </p>
        )}

        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={onExportLocal}
            className="flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule-strong)",
              color: "var(--ink-primary)",
            }}
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {exporting ? "Creating Snapshot…" : "Export Local Backup (.db)"}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onStartRestore}
            className="flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--paper-bg)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restore from Local File (.db)</span>
          </button>
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="rounded border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--ink-red-deep)",
              color: "var(--ink-red-deep)",
            }}
          >
            {errorMessage}
          </p>
        )}
      </div>

      {/* Reserved M7 Cloud Backup Slot */}
      <div
        className="mt-4 border-t pt-3"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        {cloudSlot ?? (
          <div className="flex items-start gap-2.5">
            <Cloud
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--ink-muted)" }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  Google Drive Weekly Backup
                </span>
                <span
                  className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                  style={{
                    backgroundColor: "var(--paper-surface)",
                    borderColor: "var(--paper-rule)",
                    color: "var(--ink-muted)",
                  }}
                >
                  {syncStatus}
                </span>
              </div>
              <p
                className="mt-0.5 text-[11px] leading-snug"
                style={{ color: "var(--ink-muted)" }}
              >
                Cloud backup &amp; revision history arrive in Milestone 7.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
