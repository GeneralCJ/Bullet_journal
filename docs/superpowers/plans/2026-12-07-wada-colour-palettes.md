# Sanzo Wada Vol. 1 Colour Palettes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a **Colour** theme layer featuring 5 curated combinations from Sanzo Wada’s *A Dictionary of Color Combinations (Vol. 1)* (`#263`, `#348`, `#285`, `#214`, `#253`) plus **Paper Default**, selectable independently alongside **Motif** (**Approach B**) to color buttons, accents, surfaces, and charts across the app.

**Architecture:** Palette definitions live in a typed registry (`src/shared/wadaPalettes.ts`), visual tokens live in `src/index.css` via `data-palette` selectors paired with light and `data-theme="dark"` Night Desk rules, and persistence flows through SQLite `app_settings` (`"colour_palette"`) via `settingsRepo` and `useDbSubscription(["settings"], ...)` in both `main` and `widget` windows. UI action buttons shift from hardcoded neutral surface styles to semantic `--btn-primary-*` and `--btn-secondary-*` variables.

**Tech Stack:** React 19, TypeScript 6, Tailwind CSS v4, CSS Custom Properties, Vitest, Tauri v2 (`sqlite:bujo.db` via `@tauri-apps/plugin-sql`)

**Spec:** [2026-12-07-wada-colour-palettes-design.md](file:///c:/Users/sumit/Desktop/projects/bulletjournal/docs/superpowers/specs/2026-12-07-wada-colour-palettes-design.md)

## Global Constraints

- Strict 4-layer architecture: UI components and hooks never import SQL or write queries directly; persist `"colour_palette"` only via `getSetting` / `setSetting` in `src/db/repositories/settingsRepo.ts`.
- Zero `localStorage` or `indexedDB` usage anywhere in `src/`.
- Keep **Motif** (`endpaper_motif`) and **Colour** (`colour_palette`) independent (**Approach B**).
- Keep Red/Green **Day Quality Heatmap** tokens (`--ink-red-deep`, `--ink-red-soft`, `--ink-green-soft`, `--ink-green-deep`) unchanged across all palettes.
- Preserve **Night Desk** (`data-theme="dark"`) dark paper canvas with legible contrast (`>= 4.5:1`) on primary and secondary buttons.
- Do not modify existing SQL migrations (`src-tauri/migrations/001_init.sql` already provides `app_settings`).

## Review Focus

- Corrupt or unknown `"colour_palette"` values loaded from SQLite must fall back safely to `"default"` and clear `document.documentElement.dataset.palette` rather than leaving a broken state.
- Combining `data-theme="dark"` (Night Desk) with any of the 5 `data-palette` options must never revert backgrounds to light mode or yield unreadable button text.
- Opening the **Colour** popover while **Backup** popover exists in `PaperHeader.tsx` must close cleanly on outside click, `Escape`, or opening the other popover.
- Both `"main"` (`App.tsx`) and `"widget"` (`WidgetApp.tsx`) windows must subscribe to `useColourPalette()` so quick-widget buttons stay synchronized on `db-changed`.
- Selecting **Paper Default** must restore the exact original Cotton Paper / Night Desk button and accent appearance cleanly.

---

### Task 1: Wada Vol. 1 Palette Registry & Normalization

**Files:**
- Create: `src/shared/wadaPalettes.ts`
- Test: `src/shared/wadaPalettes.test.ts`

**Interfaces:**
- Consumes: none (pure TypeScript constants and helpers)
- Produces:
  - `export type WadaPaletteId = "default" | "wada-263" | "wada-348" | "wada-285" | "wada-214" | "wada-253"`
  - `export interface WadaPaletteDefinition { id: WadaPaletteId; code: string; name: string; subtitle: string; swatches: [string, string, string, string]; }`
  - `export const WADA_PALETTES: readonly WadaPaletteDefinition[]`
  - `export function normalizePaletteId(raw: string | null | undefined): WadaPaletteId`
  - `export function getWadaPalette(id: WadaPaletteId): WadaPaletteDefinition`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import {
  getWadaPalette,
  normalizePaletteId,
  WADA_PALETTES,
} from "./wadaPalettes";

describe("wadaPalettes", () => {
  it("exposes Paper Default plus 5 curated Wada Vol. 1 palettes with 4 hex swatches each", () => {
    expect(WADA_PALETTES).toHaveLength(6);
    expect(WADA_PALETTES.map((p) => p.id)).toEqual([
      "default",
      "wada-263",
      "wada-348",
      "wada-285",
      "wada-214",
      "wada-253",
    ]);

    for (const palette of WADA_PALETTES) {
      expect(palette.swatches).toHaveLength(4);
      for (const hex of palette.swatches) {
        expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    }
  });

  it("normalizes unknown, null, and empty values safely to default", () => {
    expect(normalizePaletteId("wada-263")).toBe("wada-263");
    expect(normalizePaletteId("wada-348")).toBe("wada-348");
    expect(normalizePaletteId("wada-285")).toBe("wada-285");
    expect(normalizePaletteId("wada-214")).toBe("wada-214");
    expect(normalizePaletteId("wada-253")).toBe("wada-253");
    expect(normalizePaletteId("default")).toBe("default");
    expect(normalizePaletteId(null)).toBe("default");
    expect(normalizePaletteId(undefined)).toBe("default");
    expect(normalizePaletteId("")).toBe("default");
    expect(normalizePaletteId("unknown-999")).toBe("default");
  });

  it("returns exact palette metadata by id", () => {
    const p = getWadaPalette("wada-263");
    expect(p.code).toBe("#263");
    expect(p.swatches).toEqual(["#ae5224", "#eeb480", "#b5decc", "#34454c"]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/shared/wadaPalettes.test.ts`
Expected: FAIL because `./wadaPalettes` does not exist yet.

- [ ] **Step 3: Implement `src/shared/wadaPalettes.ts`**

Include `Paper Default` (`["#faf7f2", "#f4efe6", "#2b4c7e", "#5e584f"]`) and the 5 verified Vol. 1 palettes:
- `wada-263`: `#263`, `"Terracotta & Slate"`, `["#ae5224", "#eeb480", "#b5decc", "#34454c"]`
- `wada-348`: `#348`, `"Olive & Plum"`, `["#253122", "#437742", "#c1c494", "#501345"]`
- `wada-285`: `#285`, `"Peach & Seafoam"`, `["#f15a30", "#ae5224", "#b59392", "#b5decc"]`
- `wada-214`: `#214`, `"Indigo & Coral"`, `["#051230", "#f58e84", "#fbe6a0", "#a7d4e4"]`
- `wada-253`: `#253`, `"Plum & Apricot"`, `["#501345", "#f18f44", "#f9ee28", "#34454c"]`

Implement `normalizePaletteId(raw)` using membership against `WADA_PALETTES` and `getWadaPalette(id)` returning the matching entry or `WADA_PALETTES[0]`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/shared/wadaPalettes.test.ts`
Expected: PASS (`3 passed`).

- [ ] **Step 5: Commit**

```bash
git add src/shared/wadaPalettes.ts src/shared/wadaPalettes.test.ts
git commit -m "feat(ui): add Sanzo Wada Vol. 1 palette registry and normalization"
```

---

### Task 2: Palette CSS Variables & Dark/Light Rules

**Files:**
- Modify: `src/index.css:9-52`

**Interfaces:**
- Produces CSS custom properties on `:root` and `:root[data-theme="dark"]` (for default + `data-palette="wada-263" | "wada-348" | "wada-285" | "wada-214" | "wada-253"`):
  - `--ink-accent-secondary`
  - `--btn-primary-bg`, `--btn-primary-fg`, `--btn-primary-border`
  - `--btn-secondary-bg`, `--btn-secondary-fg`, `--btn-secondary-border`
  - Plus tuned `--paper-bg`, `--paper-surface`, `--paper-elevated`, `--paper-rule`, `--paper-rule-strong`, `--ink-accent` per palette.

- [ ] **Step 1: Add default button & secondary-accent variables to `:root` and `:root[data-theme="dark"]` in `src/index.css`**

Keep existing `--paper-*`, `--ink-*`, and `--ink-red-*`/`--ink-green-*` defaults intact so **Paper Default** renders identically to today.

- [ ] **Step 2: Add Light and Dark (`[data-theme="dark"]`) rules for all 5 `[data-palette="wada-*"]` selectors in `src/index.css`**

Ensure every Light palette keeps readable soft warm/pastel paper surfaces (`--paper-bg`, `--paper-surface`, `--paper-elevated`) with high-contrast button text (`--btn-primary-fg` against `--btn-primary-bg`), and every Dark override keeps Night Desk dark surfaces (`#191715` / `#221f1c` / `#2b2723`) with bright, legible button/accent fills. Never alter `--ink-red-*` or `--ink-green-*`.

- [ ] **Step 3: Verify CSS & TypeScript build cleanly**

Run: `npx tsc --noEmit ; npm run build`
Expected: Exit code 0 with zero errors.

- [ ] **Step 4: Commit**

```bash
git add src/index.css
git commit -m "feat(ui): add Wada Vol. 1 CSS palette tokens for light and dark paper modes"
```

---

### Task 3: SQLite Persistence Hook & Cross-Window Sync

**Files:**
- Create: `src/shared/useColourPalette.ts`
- Modify: `src/App.tsx:10-40`
- Modify: `src/features/widget/WidgetApp.tsx:18-48`

**Interfaces:**
- Consumes:
  - `getSetting`, `setSetting` from `../db/repositories/settingsRepo`
  - `useDbSubscription` from `../db/events`
  - `normalizePaletteId`, `type WadaPaletteId` from `./wadaPalettes`
- Produces:
  - `export function useColourPalette(): { paletteId: WadaPaletteId; selectPalette: (next: WadaPaletteId) => Promise<void> }`

- [ ] **Step 1: Inspect `src/features/widget/WidgetApp.tsx` lines 45-70 to confirm where `usePaperTheme()` is invoked**

Run targeted `read_file` on `src/features/widget/WidgetApp.tsx` (`StartLine: 45, EndLine: 75`) before editing.

- [ ] **Step 2: Create `src/shared/useColourPalette.ts`**

Follow the exact pattern of `usePaperTheme.ts`:
- Read `"colour_palette"` via `getSetting("colour_palette")`, normalize with `normalizePaletteId(saved)`.
- Apply to `document.documentElement.dataset.palette`: delete `dataset.palette` when `"default"`, otherwise set `document.documentElement.dataset.palette = next`.
- Subscribe via `useDbSubscription(["settings"], () => { void loadPalette(); })`.
- `selectPalette(next)` applies immediately and persists with `setSetting("colour_palette", next)`.

- [ ] **Step 3: Call `useColourPalette()` in `src/App.tsx` and `src/features/widget/WidgetApp.tsx`**

So both `"main"` and `"widget"` windows apply and sync `data-palette` in real time.

- [ ] **Step 4: Verify tests and build**

Run: `npx vitest run ; npx tsc --noEmit`
Expected: PASS (`8+` test files, zero TypeScript errors).

- [ ] **Step 5: Commit**

```bash
git add src/shared/useColourPalette.ts src/App.tsx src/features/widget/WidgetApp.tsx
git commit -m "feat(ui): persist and sync active Wada colour palette via SQLite settings"
```

---

### Task 4: Colour Palette Picker Popover in `PaperHeader`

**Files:**
- Create: `src/shared/ColourPalettePopover.tsx`
- Modify: `src/shared/PaperHeader.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes:
  - `WADA_PALETTES`, `getWadaPalette`, `type WadaPaletteId` from `./wadaPalettes`
- Produces:
  - `ColourPalettePopover({ open, paletteId, onSelectPalette }: ColourPalettePopoverProps)`
  - Optional props on `PaperHeaderProps`: `paletteId?: WadaPaletteId; onSelectPalette?: (id: WadaPaletteId) => void;`

- [ ] **Step 1: Create `src/shared/ColourPalettePopover.tsx`**

Render a dropdown dialog (`role="dialog"`) anchored under the header **Colour** button listing `Paper Default` plus the 5 Vol. 1 options (`#263`, `#348`, `#285`, `#214`, `#253`), each showing its code, name, subtitle, 4 color swatch squares, and active checkmark.

- [ ] **Step 2: Integrate the **Colour** button & popover beside **Motif** in `src/shared/PaperHeader.tsx` and wire from `src/App.tsx`**

Add `Palette` icon button showing the active palette's 2 primary swatch dots or label `"Colour"`. Handle outside click and `Escape` cleanly, and close `backupOpen` when opening `colourOpen` (and vice versa) so popovers never overlap.

- [ ] **Step 3: Verify tests and build**

Run: `npx vitest run ; npx tsc --noEmit`
Expected: PASS with zero errors.

- [ ] **Step 4: Commit**

```bash
git add src/shared/ColourPalettePopover.tsx src/shared/PaperHeader.tsx src/App.tsx
git commit -m "feat(ui): add Colour palette picker popover to header"
```

---

### Task 5: Apply Primary & Secondary Button Tokens Across UI + Full Verification

**Files:**
- Modify: `src/shared/PaperHeader.tsx`
- Modify: `src/features/habits/TodayHabitsPane.tsx`
- Modify: `src/features/daily-log/DailyLogView.tsx`
- Modify: `src/features/daily-log/UnfinishedTasksBanner.tsx`
- Modify: `src/features/monthly-log/MonthlyLogView.tsx`
- Modify: `src/features/analytics/HabitAnalyticsView.tsx`

**Interfaces:**
- Consumes CSS variables defined in Task 2 (`--btn-primary-bg`, `--btn-primary-fg`, `--btn-primary-border`, `--btn-secondary-bg`, `--btn-secondary-fg`, `--btn-secondary-border`, `--ink-accent-secondary`).

- [ ] **Step 1: Read remaining button blocks in `TodayHabitsPane.tsx`, `DailyLogView.tsx`, and `MonthlyLogView.tsx` to verify exact target lines**

Inspect primary and secondary action buttons before editing so no markup or behavior is broken.

- [ ] **Step 2: Apply `--btn-primary-*` to primary CTAs and active segmented controls**

Update primary buttons (`+ Add` tracker button in `TodayHabitsPane.tsx`, `Add` master task button in `MonthlyLogView.tsx`, `Carry All Yesterday's` in `UnfinishedTasksBanner.tsx`, active mode pills in `DailyLogView.tsx` and `HabitAnalyticsView.tsx`) to use `--btn-primary-bg`, `--btn-primary-fg`, and `--btn-primary-border`.

- [ ] **Step 3: Apply `--btn-secondary-*` and `--ink-accent-secondary` to secondary buttons and navigation pills**

Update `Collections`, `Backup`, `Motif`, `Colour`, `Night Desk`, `Paper Sheet`, and Today jump pills so buttons visibly transform across all 5 Wada combinations while **Paper Default** resolves to the original neutral palette.

- [ ] **Step 4: Run full verification suite & hygiene check**

Run:
- `npx vitest run`
- `npx tsc --noEmit`
- `npm run build`
- `Get-ChildItem -Path src -Recurse -File -Include *.ts,*.tsx | Select-String -Pattern "localStorage|indexedDB"`

Expected: All tests pass, TypeScript + Vite build exit 0, and browser storage scan returns zero matches.

- [ ] **Step 5: Commit**

```bash
git add src/shared/PaperHeader.tsx src/features/habits/TodayHabitsPane.tsx src/features/daily-log/DailyLogView.tsx src/features/daily-log/UnfinishedTasksBanner.tsx src/features/monthly-log/MonthlyLogView.tsx src/features/analytics/HabitAnalyticsView.tsx
git commit -m "feat(ui): style primary and secondary buttons with Wada palette tokens"
```
