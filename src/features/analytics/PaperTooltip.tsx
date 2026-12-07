interface TooltipPayloadItem {
  name?: string;
  value?: number | string | null;
  color?: string;
  payload?: Record<string, unknown>;
}

interface PaperTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
  formatValue?: (val: number, name?: string) => string;
}

export function PaperTooltip({
  active,
  label,
  payload,
  formatValue,
}: PaperTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const firstPayload = payload[0]?.payload;
  const note =
    typeof firstPayload?.note === "string" ? firstPayload.note.trim() : "";

  return (
    <div
      className="max-w-xs rounded-md border px-3 py-2 text-xs shadow-md"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule-strong)",
        color: "var(--ink-primary)",
      }}
    >
      <p
        className="mb-1 border-b pb-1 font-serif text-xs font-semibold"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        {label}
      </p>

      <div className="space-y-0.5 font-mono text-[11px]">
        {payload.map((entry, idx) => {
          if (entry.value === null || entry.value === undefined) return null;
          const numericVal = Number(entry.value);
          const display =
            !Number.isNaN(numericVal) && formatValue
              ? formatValue(numericVal, entry.name)
              : String(entry.value);
          return (
            <div key={idx} className="flex items-center justify-between gap-3">
              <span style={{ color: "var(--ink-secondary)" }}>
                {entry.name}:
              </span>
              <span className="font-medium" style={{ color: "var(--ink-primary)" }}>
                {display}
              </span>
            </div>
          );
        })}
      </div>

      {note && (
        <p
          className="mt-1.5 border-t pt-1 text-[11px] italic"
          style={{
            borderColor: "var(--paper-rule)",
            color: "var(--ink-secondary)",
          }}
        >
          “{note}”
        </p>
      )}
    </div>
  );
}
