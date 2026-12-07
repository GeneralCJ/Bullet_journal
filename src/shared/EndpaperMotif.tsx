import type { CSSProperties } from "react";

interface EndpaperFlourishProps {
  className?: string;
  style?: CSSProperties;
}

/**
 * Original monochrome stationery botanical/paisley corner flourish in SVG.
 * Uses currentColor so parent can bind Paper Design System ink/rule tokens.
 */
function BotanicalPaisleyFlourish({
  className,
  style,
}: EndpaperFlourishProps) {
  return (
    <svg
      viewBox="0 0 260 260"
      fill="none"
      aria-hidden="true"
      className={className}
      style={style}
    >
      {/* Outer sweeping paisley teardrop */}
      <path
        d="M24 236 C28 148, 72 82, 134 52 C178 30, 222 44, 214 82 C206 116, 168 122, 152 102 C142 90, 152 72, 168 74 C178 75, 182 86, 174 92"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      {/* Inner companion curve */}
      <path
        d="M44 236 C48 164, 86 106, 138 78 C166 63, 194 72, 188 94"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        strokeDasharray="3 5"
      />
      {/* Fine botanical leaves along main stem */}
      <path
        d="M66 156 C46 146, 40 124, 54 114 C68 126, 72 142, 66 156 Z"
        stroke="currentColor"
        strokeWidth="1"
      />
      <path
        d="M98 112 C80 96, 80 74, 96 68 C108 82, 108 100, 98 112 Z"
        stroke="currentColor"
        strokeWidth="1"
      />
      <path
        d="M116 148 C134 138, 154 144, 158 160 C140 166, 124 160, 116 148 Z"
        stroke="currentColor"
        strokeWidth="1"
      />
      <path
        d="M84 188 C104 182, 124 190, 126 208 C108 210, 92 202, 84 188 Z"
        stroke="currentColor"
        strokeWidth="1"
      />
      {/* Delicate scalloped crown petals */}
      <path
        d="M140 34 C146 22, 160 22, 164 34 C176 26, 190 32, 188 46 C202 44, 212 56, 204 68"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      {/* Secondary vine & buds */}
      <path
        d="M24 236 C68 228, 122 216, 174 182 C194 168, 210 152, 224 134"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      <circle cx="228" cy="128" r="3" stroke="currentColor" strokeWidth="1" />
      <circle cx="196" cy="144" r="2.2" stroke="currentColor" strokeWidth="0.9" />
      <circle cx="130" cy="40" r="2" fill="currentColor" />
      <circle cx="52" cy="96" r="1.75" fill="currentColor" />
      <circle cx="164" cy="176" r="1.75" fill="currentColor" />
    </svg>
  );
}

/**
 * Subtle outer-margin stationery backdrop rendered only on spacious viewports
 * (hidden on narrow screens) so it sits strictly in unused outer margins
 * and never competes with forms, charts, or journal text.
 */
export function EndpaperBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 hidden overflow-hidden xl:block"
      style={{ color: "var(--ink-muted)" }}
    >
      <BotanicalPaisleyFlourish className="absolute -bottom-6 -left-6 h-72 w-72 opacity-[0.065]" />
      <BotanicalPaisleyFlourish className="absolute -right-6 -top-6 h-72 w-72 rotate-180 opacity-[0.065]" />
    </div>
  );
}

/**
 * Compact centered stationery emblem for quiet empty-state pages.
 */
export function EndpaperEmblem({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none mx-auto flex items-center justify-center ${className}`}
      style={{ color: "var(--ink-muted)" }}
    >
      <svg
        viewBox="0 0 80 80"
        fill="none"
        className="h-14 w-14 opacity-30"
      >
        {/* Symmetric stationery crest with paisley curl */}
        <path
          d="M40 68 C40 48, 40 28, 40 12"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M40 12 C48 12, 54 18, 50 24 C46 28, 40 24, 42 19"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <path
          d="M40 48 C26 44, 18 32, 22 20 C32 24, 38 34, 40 48 Z"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <path
          d="M40 48 C54 44, 62 32, 58 20 C48 24, 42 34, 40 48 Z"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <path
          d="M40 60 C28 58, 22 50, 24 42 C32 45, 37 52, 40 60 Z"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M40 60 C52 58, 58 50, 56 42 C48 45, 43 52, 40 60 Z"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="16" cy="36" r="1.5" fill="currentColor" />
        <circle cx="64" cy="36" r="1.5" fill="currentColor" />
        <line
          x1="18"
          y1="68"
          x2="62"
          y2="68"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeDasharray="2 3"
        />
      </svg>
    </div>
  );
}
