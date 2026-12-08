import { useEffect } from "react";
import { Loader2, Pin, Power, X } from "lucide-react";

interface StartupPromptModalProps {
  open: boolean;
  busy: boolean;
  error: string | null;
  onAccept: () => void;
  onDecline: () => void;
}

export function StartupPromptModal({
  open,
  busy,
  error,
  onAccept,
  onDecline,
}: StartupPromptModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onDecline();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onDecline]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onDecline();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Open Pinned Panel on Startup"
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
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule-strong)",
                color: "var(--ink-accent)",
              }}
            >
              <Power className="h-4 w-4" />
            </div>
            <div>
              <h2
                className="font-serif text-xl font-semibold"
                style={{ color: "var(--ink-primary)" }}
              >
                Open Pinned on Startup?
              </h2>
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                Zero-friction daily tasks when you turn on your PC or Mac.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onDecline}
            aria-label="Close startup prompt"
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
            className="rounded border px-3 py-2.5"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            When enabled, turning on your laptop or PC launches{" "}
            <strong style={{ color: "var(--ink-primary)" }}>
              only the compact pinned panel
            </strong>{" "}
            (Today&apos;s Tasks &amp; WNDT) quietly in the corner or side edge—so
            you don&apos;t have to open the bigger journal first.
          </div>

          <p style={{ color: "var(--ink-muted)" }}>
            You can switch this on or off anytime from the{" "}
            <span className="font-medium" style={{ color: "var(--ink-primary)" }}>
              Startup
            </span>{" "}
            button in the top header.
          </p>

          {error && (
            <div
              className="rounded border px-3 py-2 text-xs"
              style={{
                borderColor: "var(--ink-red-deep)",
                color: "var(--ink-red-deep)",
              }}
            >
              Could not update system startup automatically: {error}
            </div>
          )}
        </div>

        <div
          className="mt-5 flex items-center justify-end gap-2 border-t pt-3"
          style={{ borderColor: "var(--paper-rule)" }}
        >
          <button
            type="button"
            disabled={busy}
            onClick={onDecline}
            className="rounded border px-3 py-1.5 text-xs font-medium disabled:opacity-40"
            style={{
              backgroundColor: "var(--btn-secondary-bg)",
              borderColor: "var(--btn-secondary-border)",
              color: "var(--btn-secondary-fg)",
            }}
          >
            Not Now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onAccept}
            className="flex items-center gap-1.5 rounded border px-3.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--btn-primary-bg)",
              borderColor: "var(--btn-primary-border)",
              color: "var(--btn-primary-fg)",
            }}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Pin className="h-3.5 w-3.5" />
            )}
            <span>Yes, Open Pinned on Startup</span>
          </button>
        </div>
      </div>
    </div>
  );
}
