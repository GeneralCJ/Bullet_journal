import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft } from "lucide-react";
import type { Collection } from "../../db/types";
import {
  extractCollectionTag,
  formatTimeRange,
  parseRapidInput,
} from "../../shared/timeParser";

interface RapidEntryInputProps {
  collections: Collection[];
  onAdd: (rawInput: string, collectionId: string | null) => Promise<boolean>;
}

const TYPE_LABEL: Record<"task" | "event" | "note", string> = {
  task: "Task •",
  event: "Event ○",
  note: "Note –",
};

export function RapidEntryInput({ collections, onAdd }: RapidEntryInputProps) {
  const [value, setValue] = useState("");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const parsedPreview = useMemo(() => {
    const { cleanedText, tagName } = extractCollectionTag(value);
    const parsed = parseRapidInput(cleanedText);
    return { parsed, tagName };
  }, [value]);

  const previewTime = useMemo(
    () =>
      formatTimeRange(
        parsedPreview.parsed.startTime,
        parsedPreview.parsed.endTime
      ),
    [parsedPreview.parsed.startTime, parsedPreview.parsed.endTime]
  );

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!parsedPreview.parsed.content.trim() || submitting) return;

    setSubmitting(true);
    try {
      const ok = await onAdd(value, selectedCollectionId);
      if (ok) {
        setValue("");
      }
    } finally {
      setSubmitting(false);
      requestAnimationFrame(() => {
        inputRef.current?.blur();
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mb-4">
      <div
        className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 transition-colors focus-within:ring-1"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule-strong)",
          ["--tw-ring-color" as string]: "var(--ink-accent)",
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Rapid log… e.g. 2pm-4pm Read book #DSA"
          aria-label="Rapid log entry"
          className="min-w-[180px] flex-1 bg-transparent text-[15px] focus:outline-none"
          style={{ color: "var(--ink-primary)" }}
        />

        {value.trim().length > 0 && (
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className="rounded border px-1.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule)",
                color: "var(--ink-secondary)",
              }}
            >
              {TYPE_LABEL[parsedPreview.parsed.entryType]}
            </span>
            {previewTime && (
              <span
                className="rounded border px-1.5 py-0.5 font-mono text-[11px]"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-accent)",
                }}
              >
                {previewTime}
              </span>
            )}
            {parsedPreview.tagName && (
              <span
                className="rounded border px-1.5 py-0.5 text-[11px]"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-secondary)",
                }}
              >
                #{parsedPreview.tagName}
              </span>
            )}
          </div>
        )}

        {collections.length > 0 && (
          <select
            aria-label="Collection tag"
            value={selectedCollectionId ?? ""}
            onChange={(e) => setSelectedCollectionId(e.target.value || null)}
            className="h-7 rounded border px-1.5 text-xs focus:outline-none"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            <option value="">No tag</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.name}
              </option>
            ))}
          </select>
        )}

        <button
          type="submit"
          disabled={!parsedPreview.parsed.content.trim() || submitting}
          title="Add entry (Enter)"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded border transition-opacity disabled:opacity-35"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor: "var(--paper-rule)",
            color: "var(--ink-primary)",
          }}
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-1.5 text-xs" style={{ color: "var(--ink-muted)" }}>
        e.g. <span className="font-mono">2pm-4pm Read book</span> ·{" "}
        <span className="font-mono">t:</span> task ·{" "}
        <span className="font-mono">e:</span> event ·{" "}
        <span className="font-mono">n:</span> note ·{" "}
        <span className="font-mono">#Tag</span>
      </p>
    </form>
  );
}
