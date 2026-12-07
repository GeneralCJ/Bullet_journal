import { useEffect } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { extractFileName } from "../../services/backup/backupUtils";

interface RestoreConfirmModalProps {
  filePath: string | null;
  restoring: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function RestoreConfirmModal({
  filePath,
  restoring,
  error,
  onCancel,
  onConfirm,
}: RestoreConfirmModalProps) {
  useEffect(() => {
    if (!filePath) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !restoring) onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [filePath, restoring, onCancel]);

  if (!filePath) return null;

  const fileName = extractFileName(filePath);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !restoring) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm Backup Restore"
        className="w-full max-w-md rounded-lg border p-5 shadow-lg"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule-strong)",
        }}
      >
        <div
          className="mb-4 flex items-start justify-between border-b pb-3"
          style={{ borderColor: "var(--paper-rule)" }}
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className="h-5 w-5 shrink-0"
              style={{ color: "var(--ink-red-deep)" }}
            />
            <div>
              <h2
                className="font-serif text-xl font-semibold"
                style={{ color: "var(--ink-primary)" }}
              >
                Restore Backup?
              </h2>
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                Current local journal data will be replaced.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={restoring}
            onClick={onCancel}
            aria-label="Close restore confirmation"
            className="flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs leading-relaxed">
          <div
            className="rounded border px-3 py-2"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
            }}
          >
            <span
              className="block text-[10px] tracking-wide uppercase"
              style={{ color: "var(--ink-muted)" }}
            >
              Selected Snapshot
            </span>
            <span
              className="mt-0.5 block truncate font-mono text-xs font-medium"
              title={filePath}
              style={{ color: "var(--ink-primary)" }}
            >
              {fileName}
            </span>
          </div>

          <p style={{ color: "var(--ink-secondary)" }}>
            Before swapping, BuJo verifies the SQLite file and tables, then
            saves an automatic safety copy (
            <span className="font-mono">bujo-pre-restore-*.db</span>) inside App
            Data. The app will reload once restored.
          </p>

          {error && (
            <p
              role="alert"
              className="rounded border px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--ink-red-deep)",
                color: "var(--ink-red-deep)",
              }}
            >
              {error}
            </p>
          )}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={restoring}
            onClick={onCancel}
            className="rounded-md border px-3 py-1.5 text-xs font-medium disabled:opacity-40"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule-strong)",
              color: "var(--ink-secondary)",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={restoring}
            onClick={onConfirm}
            className="flex items-center gap-1.5 rounded-md border px-3.5 py-1.5 text-xs font-medium disabled:opacity-60"
            style={{
              backgroundColor: "var(--ink-red-deep)",
              borderColor: "var(--ink-red-deep)",
              color: "#FAF7F2",
            }}
          >
            {restoring && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{restoring ? "Restoring…" : "Replace & Restore"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
