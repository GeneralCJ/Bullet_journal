import { useEffect, useRef, useState } from "react";
import { Check, Minus, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import type { Collection, Entry } from "../../db/types";
import { formatMinutes, formatTimeRange } from "../../shared/timeParser";

interface EntryRowProps {
  entry: Entry;
  collection?: Collection;
  onToggleStatus: (entry: Entry) => Promise<void>;
  onToggleDrop: (entry: Entry) => Promise<void>;
  onEdit: (id: string, rawEdited: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
}

function getSignifier(entry: Entry): string {
  if (entry.status === "migrated") return ">";
  if (entry.status === "dropped") return "—";
  if (entry.entry_type === "event") {
    return entry.status === "done" ? "×" : "○";
  }
  if (entry.entry_type === "note") {
    return "–";
  }
  return entry.status === "done" ? "×" : "•";
}

function buildEditableString(entry: Entry): string {
  const prefix =
    entry.entry_type === "event"
      ? "e: "
      : entry.entry_type === "note"
        ? "n: "
        : "";
  let timePart = "";
  if (entry.start_time !== null && entry.end_time !== null) {
    timePart = `${formatMinutes(entry.start_time)}-${formatMinutes(entry.end_time)} `;
  } else if (entry.start_time !== null) {
    timePart = `@${formatMinutes(entry.start_time)} `;
  }
  return `${prefix}${timePart}${entry.content}`;
}

export function EntryRow({
  entry,
  collection,
  onToggleStatus,
  onToggleDrop,
  onEdit,
  onDelete,
}: EntryRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editing]);

  const timeLabel = formatTimeRange(entry.start_time, entry.end_time);
  const signifier = getSignifier(entry);
  const isCompleted = entry.status === "done";
  const isDropped = entry.status === "dropped";
  const isMigrated = entry.status === "migrated";
  const isNote = entry.entry_type === "note";

  function startEditing() {
    setDraft(buildEditableString(entry));
    setEditing(true);
  }

  async function submitEdit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await onEdit(entry.id, draft);
    if (ok) {
      setEditing(false);
    }
  }

  if (editing) {
    return (
      <form
        onSubmit={submitEdit}
        className="paper-row flex items-center gap-2 py-2"
      >
        <input
          ref={editInputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setEditing(false);
            }
          }}
          aria-label="Edit journal entry"
          className="min-w-0 flex-1 rounded border px-2 py-1 text-[15px] focus:outline-none"
          style={{
            backgroundColor: "var(--paper-elevated)",
            borderColor: "var(--ink-accent)",
            color: "var(--ink-primary)",
          }}
        />
        <button
          type="submit"
          aria-label="Save edit"
          className="flex h-7 w-7 items-center justify-center rounded border"
          style={{
            backgroundColor: "var(--paper-elevated)",
            borderColor: "var(--paper-rule)",
            color: "var(--ink-accent)",
          }}
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Cancel edit"
          onClick={() => setEditing(false)}
          className="flex h-7 w-7 items-center justify-center rounded border"
          style={{
            backgroundColor: "var(--paper-elevated)",
            borderColor: "var(--paper-rule)",
            color: "var(--ink-secondary)",
          }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </form>
    );
  }

  return (
    <li className="paper-row group flex items-start gap-2.5 py-2">
      <button
        type="button"
        disabled={isNote || isMigrated}
        onClick={() => onToggleStatus(entry)}
        title={
          isNote
            ? "Note"
            : isMigrated
              ? "Carried forward"
              : isCompleted
                ? "Mark open"
                : isDropped
                  ? "Restore task"
                  : "Complete"
        }
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border border-transparent font-mono text-base font-semibold transition-colors hover:border-[var(--paper-rule-strong)] hover:bg-[var(--paper-surface)] disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent"
        style={{
          color:
            isCompleted || isDropped || isMigrated
              ? "var(--ink-secondary)"
              : entry.entry_type === "event"
                ? "var(--ink-accent)"
                : "var(--ink-primary)",
        }}
      >
        {signifier}
      </button>

      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
        {timeLabel && (
          <span
            className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-xs leading-none"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
              color:
                isCompleted || isDropped || isMigrated
                  ? "var(--ink-secondary)"
                  : "var(--ink-primary)",
            }}
          >
            {timeLabel}
          </span>
        )}

        <span
          className={`text-[15px] leading-relaxed break-words transition-opacity duration-150 ${
            isCompleted || isDropped ? "paper-strike" : ""
          }`}
          style={{
            color:
              isCompleted || isDropped || isMigrated
                ? "var(--ink-secondary)"
                : "var(--ink-primary)",
          }}
        >
          {entry.content}
        </span>

        {collection && (
          <span
            className="rounded border px-1.5 py-0.5 text-[10px] leading-none"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
              color: collection.color,
            }}
          >
            #{collection.name}
          </span>
        )}

        {entry.migrated_count > 0 && (
          <span
            className="rounded border px-1 py-0.5 font-mono text-[10px] leading-none"
            title={`Carried forward ${entry.migrated_count} time(s)`}
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor:
                entry.migrated_count >= 3
                  ? "var(--ink-red-deep)"
                  : "var(--paper-rule)",
              color:
                entry.migrated_count >= 3
                  ? "var(--ink-red-deep)"
                  : "var(--ink-muted)",
            }}
          >
            &gt;×{entry.migrated_count}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        {!isNote && !isMigrated && (
          <button
            type="button"
            onClick={() => onToggleDrop(entry)}
            title={isDropped ? "Restore task" : "Drop task (—)"}
            aria-label={isDropped ? "Restore task" : "Drop task"}
            className="flex h-6 w-6 items-center justify-center rounded transition-colors hover:opacity-80"
            style={{ color: "var(--ink-muted)" }}
          >
            {isDropped ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Minus className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={startEditing}
          title="Edit entry"
          aria-label="Edit entry"
          className="flex h-6 w-6 items-center justify-center rounded transition-colors hover:opacity-80"
          style={{ color: "var(--ink-muted)" }}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onDelete(entry.id)}
          title="Delete entry"
          aria-label="Delete entry"
          className="flex h-6 w-6 items-center justify-center rounded transition-colors hover:opacity-80"
          style={{ color: "var(--ink-red-deep)" }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}
