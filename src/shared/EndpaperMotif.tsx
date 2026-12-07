import paisleyEndpaperUrl from "../assets/paisley-endpaper.jpg";

/**
 * Full-color watermark-free botanical paisley backdrop rendered behind the journal's
 * Cotton Paper cards, filling outer margins, card gaps, and lower empty space.
 */
export function EndpaperBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
      style={{
        backgroundImage: `url(${paisleyEndpaperUrl})`,
        backgroundRepeat: "repeat",
        backgroundSize: "440px 440px",
        backgroundPosition: "top left",
      }}
    />
  );
}

/**
 * Compact circular paisley bookplate medallion for quiet empty-state cards.
 */
export function EndpaperEmblem({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none mx-auto flex h-14 w-14 items-center justify-center rounded-full border p-1 shadow-xs ${className}`}
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule-strong)",
      }}
    >
      <div
        className="h-full w-full rounded-full border"
        style={{
          borderColor: "var(--paper-rule)",
          backgroundImage: `url(${paisleyEndpaperUrl})`,
          backgroundSize: "190px 190px",
          backgroundPosition: "center",
        }}
      />
    </div>
  );
}
