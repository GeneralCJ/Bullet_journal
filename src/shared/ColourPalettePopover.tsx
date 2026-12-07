import { Check } from "lucide-react";
import { WADA_PALETTES, type WadaPaletteId } from "./wadaPalettes";

interface ColourPalettePopoverProps {
  open: boolean;
  paletteId: WadaPaletteId;
  onSelectPalette: (id: WadaPaletteId) => void;
}

export function ColourPalettePopover({
  open,
  paletteId,
  onSelectPalette,
}: ColourPalettePopoverProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Wada Vol. 1 Colour Combinations"
      className="absolute right-0 top-full z-40 mt-2 w-80 rounded-lg border p-3 shadow-lg"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule-strong)",
      }}
    >
      <div
        className="mb-2 border-b pb-2"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        <h3
          className="font-serif text-base font-semibold"
          style={{ color: "var(--ink-primary)" }}
        >
          Colour Combinations
        </h3>
        <p className="mt-0.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
          Sanzo Wada · Vol. 1 — tints buttons, highlights &amp; paper surfaces
        </p>
      </div>

      <div className="space-y-1.5">
        {WADA_PALETTES.map((palette) => {
          const active = palette.id === paletteId;
          return (
            <button
              key={palette.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectPalette(palette.id)}
              className="flex w-full items-center justify-between gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors hover:opacity-95"
              style={{
                backgroundColor: active
                  ? "var(--paper-surface)"
                  : "var(--paper-elevated)",
                borderColor: active
                  ? "var(--ink-accent)"
                  : "var(--paper-rule)",
              }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="rounded px-1 py-0.5 font-mono text-[10px] font-medium"
                    style={{
                      backgroundColor: "var(--paper-bg)",
                      color: "var(--ink-secondary)",
                    }}
                  >
                    {palette.code}
                  </span>
                  <span
                    className="truncate text-xs font-semibold"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {palette.name}
                  </span>
                </div>
                <p
                  className="mt-0.5 truncate text-[10px]"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {palette.subtitle}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <span className="flex items-center gap-0.5">
                  {palette.swatches.map((hex, index) => (
                    <span
                      key={`${palette.id}-swatch-${index}`}
                      className="h-3.5 w-3.5 rounded-xs border"
                      style={{
                        backgroundColor: hex,
                        borderColor: "var(--paper-rule-strong)",
                      }}
                    />
                  ))}
                </span>
                <span className="flex h-4 w-4 items-center justify-center">
                  {active && (
                    <Check
                      className="h-3.5 w-3.5"
                      style={{ color: "var(--ink-accent)" }}
                    />
                  )}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
