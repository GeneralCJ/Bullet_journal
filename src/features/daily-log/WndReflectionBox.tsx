interface WndReflectionBoxProps {
  value: string;
  saveState: "idle" | "saving" | "saved";
  onChange: (nextValue: string) => void;
  onBlur: () => void;
}

export function WndReflectionBox({
  value,
  saveState,
  onChange,
  onBlur,
}: WndReflectionBoxProps) {
  return (
    <section
      className="mt-6 rounded-lg border p-4"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <h2
          className="font-serif text-base font-medium"
          style={{ color: "var(--ink-primary)" }}
        >
          WND · Why Not Done &amp; Daily Reflection
        </h2>
        <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
          {saveState === "saving"
            ? "Saving…"
            : saveState === "saved"
              ? "Saved"
              : ""}
        </span>
      </div>

      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        rows={4}
        placeholder="What slowed you down today? Any lesson or adjustment for tomorrow…"
        aria-label="Why Not Done daily reflection"
        className="w-full resize-y rounded border px-3 py-2 text-sm leading-7 focus:ring-1 focus:outline-none"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule)",
          color: "var(--ink-primary)",
          ["--tw-ring-color" as string]: "var(--ink-accent)",
        }}
      />
    </section>
  );
}
