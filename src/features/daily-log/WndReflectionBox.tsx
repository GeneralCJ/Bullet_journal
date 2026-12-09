import { AutoGrowTextarea } from "../../shared/AutoGrowTextarea";

interface WndReflectionBoxProps {
  value: string;
  saveState: "idle" | "unsaved" | "saving" | "saved";
  onChange: (nextValue: string) => void;
  onEnterSave: () => void | Promise<void>;
}

export function WndReflectionBox({
  value,
  saveState,
  onChange,
  onEnterSave,
}: WndReflectionBoxProps) {
  return (
    <section
      className="mt-6 rounded-lg border p-4"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2
          className="font-serif text-base font-medium"
          style={{ color: "var(--ink-primary)" }}
        >
          WND · Why Not Done &amp; Daily Reflection
        </h2>
        <span
          className="font-mono text-xs"
          style={{
            color:
              saveState === "unsaved"
                ? "var(--ink-accent)"
                : "var(--ink-secondary)",
          }}
        >
          {saveState === "unsaved"
            ? "Unsaved · press Enter"
            : saveState === "saving"
              ? "Saving…"
              : saveState === "saved"
                ? "Saved"
                : "Enter to save · Shift+Enter newline"}
        </span>
      </div>

      <AutoGrowTextarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onEnterSave={onEnterSave}
        rows={3}
        placeholder="What slowed you down today? Press Enter to save (Shift+Enter for new line)…"
        aria-label="Why Not Done daily reflection"
        className="w-full rounded border px-3 py-2.5 text-[15px] leading-7 focus:ring-1 focus:outline-none"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor:
            saveState === "unsaved"
              ? "var(--ink-accent)"
              : "var(--paper-rule-strong)",
          color: "var(--ink-primary)",
          ["--tw-ring-color" as string]: "var(--ink-accent)",
        }}
      />
    </section>
  );
}
