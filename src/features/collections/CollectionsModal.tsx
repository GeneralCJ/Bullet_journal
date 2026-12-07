import { useEffect, useState } from "react";
import { Archive, Plus, RotateCcw, Trash2, X } from "lucide-react";
import type { Collection } from "../../db/types";
import { COLLECTION_INK_COLORS } from "./useCollections";

interface CollectionsModalProps {
  open: boolean;
  collections: Collection[];
  onClose: () => void;
  onAdd: (name: string, color: string) => Promise<Collection | null>;
  onUpdate: (
    id: string,
    patch: { name?: string; color?: string; archived?: number }
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function CollectionsModal({
  open,
  collections,
  onClose,
  onAdd,
  onUpdate,
  onDelete,
}: CollectionsModalProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(COLLECTION_INK_COLORS[0].hex);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      setError(null);
      await onAdd(trimmed, color);
      setName("");
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes("UNIQUE")
          ? `A collection named "${trimmed}" already exists.`
          : "Could not create collection."
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Manage Collections"
        className="w-full max-w-md rounded-lg border p-5 shadow-lg"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule-strong)",
        }}
      >
        <div
          className="mb-4 flex items-center justify-between border-b pb-3"
          style={{ borderColor: "var(--paper-rule)" }}
        >
          <div>
            <h2
              className="font-serif text-xl font-semibold"
              style={{ color: "var(--ink-primary)" }}
            >
              Collections
            </h2>
            <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
              Tag entries with <span className="font-mono">#Name</span> or the
              tag selector (e.g. DSA, Cohort, College).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Collections modal"
            className="flex h-7 w-7 items-center justify-center rounded border"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="mb-4 space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New collection name…"
              className="min-w-0 flex-1 rounded border px-3 py-1.5 text-sm focus:outline-none"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            />
            <button
              type="submit"
              disabled={!name.trim()}
              className="flex items-center gap-1 rounded border px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
              style={{
                backgroundColor: "var(--btn-primary-bg)",
                borderColor: "var(--btn-primary-border)",
                color: "var(--btn-primary-fg)",
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
              Ink color:
            </span>
            {COLLECTION_INK_COLORS.map((swatch) => (
              <button
                key={swatch.hex}
                type="button"
                title={swatch.name}
                onClick={() => setColor(swatch.hex)}
                className="h-5 w-5 rounded-full border-2 transition-transform"
                style={{
                  backgroundColor: swatch.hex,
                  borderColor:
                    color === swatch.hex
                      ? "var(--ink-primary)"
                      : "transparent",
                  transform: color === swatch.hex ? "scale(1.1)" : "scale(1)",
                }}
              />
            ))}
          </div>

          {error && (
            <p className="text-xs" style={{ color: "var(--ink-red-deep)" }}>
              {error}
            </p>
          )}
        </form>

        <ul
          className="max-h-64 divide-y overflow-y-auto border-t"
          style={{ borderColor: "var(--paper-rule)" }}
        >
          {collections.length === 0 ? (
            <li
              className="py-5 text-center text-xs"
              style={{ color: "var(--ink-muted)" }}
            >
              No collections yet. Create one above to group tasks and tracks.
            </li>
          ) : (
            collections.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-2 py-2.5"
                style={{ borderColor: "var(--paper-rule)" }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  <span
                    className={`truncate text-sm ${
                      c.archived ? "line-through opacity-55" : ""
                    }`}
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {c.name}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(c.id, { archived: c.archived ? 0 : 1 })
                    }
                    title={c.archived ? "Restore" : "Archive"}
                    className="flex h-6 w-6 items-center justify-center rounded hover:opacity-80"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {c.archived ? (
                      <RotateCcw className="h-3.5 w-3.5" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(c.id)}
                    title="Delete collection"
                    className="flex h-6 w-6 items-center justify-center rounded hover:opacity-80"
                    style={{ color: "var(--ink-red-deep)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
