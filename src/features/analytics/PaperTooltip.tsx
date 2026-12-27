export interface TooltipPayloadItem {
  name?: string | number;
  value?: number | string | readonly (number | string)[] | null;
  color?: string;
  payload?: Record<string, unknown>;
}

interface PaperTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: readonly TooltipPayloadItem[];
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
  const meta =
    typeof firstPayload?.meta === "string" ? firstPayload.meta.trim() : "";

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
        {String(label ?? "")}
      </p>

      <div className="space-y-0.5 font-mono text-[11px]">
        {payload.map((entry, idx) => {
          if (entry.value === null || entry.value === undefined) return null;
          const entryName =
            entry.name !== undefined ? String(entry.name) : undefined;

          let display: string;
          if (Array.isArray(entry.value) && entry.value.length === 2) {
            const lo = Number(entry.value[0]);
            const hi = Number(entry.value[1]);
            display =
              !Number.isNaN(lo) && !Number.isNaN(hi) && formatValue
                ? `${formatValue(lo, entryName)} – ${formatValue(hi, entryName)}`
                : `${entry.value[0]} – ${entry.value[1]}`;
          } else {
            const numericVal = Number(entry.value);
            display =
              !Number.isNaN(numericVal) && formatValue
                ? formatValue(numericVal, entryName)
                : String(entry.value);
          }

          return (
            <div key={idx} className="flex items-center justify-between gap-3">
              <span style={{ color: "var(--ink-secondary)" }}>
                {entryName ?? "Value"}:
              </span>
              <span
                className="font-medium"
                style={{ color: "var(--ink-primary)" }}
              >
                {display}
              </span>
            </div>
          );
        })}
      </div>

      {meta && (
        <p
          className="mt-1 font-mono text-[10px]"
          style={{ color: "var(--ink-muted)" }}
        >
          {meta}
        </p>
      )}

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
