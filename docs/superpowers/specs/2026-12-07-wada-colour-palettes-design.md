# Design: Sanzo Wada Vol. 1 Colour Palettes (`Approach B`)

## Intent & Why
Add a **Colour** visual layer powered by 5 curated palettes from Sanzo Wada’s *A Dictionary of Color Combinations (Vol. 1)* alongside the existing **Plain** (Cotton Paper / Night Desk) and **Motif** (paisley backdrop) looks. The goal is to color buttons, active tabs, borders, charts, and subtle surface washes cohesively so you can preview and switch between all 5 combinations directly in the running app.

## Goals & Non-Goals
- **Goals:**
  - Keep **Motif** (`on`/`off`) and **Colour** (`default` + 5 Vol. 1 palettes) independent (**Approach B**) so you can test palettes both with Plain Paper and over Motif.
  - Introduce semantic button & secondary-accent CSS variables (`--btn-primary-bg`, `--btn-primary-fg`, `--btn-secondary-bg`, `--btn-secondary-border`, `--btn-secondary-fg`, `--ink-accent-secondary`) alongside existing `--paper-*` and `--ink-accent` tokens in `src/index.css`.
  - Include all 5 verified Vol. 1 combinations (`#263`, `#348`, `#285`, `#214`, `#253`) in a 1-click **Colour** popover in `PaperHeader.tsx`.
  - Persist selection in SQLite `app_settings` (`key = "colour_palette"`) with cross-window `db-changed` sync (zero `localStorage`).
  - Keep **Paper Default** one click away (plus clean Git isolation for full revert).
- **Non-Goals:**
  - Do not recolor the Red/Green **Day Quality Heatmap** semantics (`--ink-red-*`, `--ink-green-*`).
  - Do not replace Night Desk dark paper surfaces; dark mode keeps dark paper backgrounds with legible palette-matched accents.
  - Do not alter DB schema migrations (`app_settings` already stores key-value strings).

## Approaches Considered
1. **Approach A — 3-Way Mutually Exclusive Style (`Plain` | `Motif` | `Colour`):** Cleaner separation so Motif and Colour never visually clash, at the cost of not being able to mix colorful Wada buttons with the paisley backdrop.
2. **Approach B (Selected) — Independent `Motif` Toggle + `Colour` Palette Picker:** Keeps `Motif` independent and adds a `Colour` selector (`Paper Default` + 5 Vol. 1 palettes). Chosen because you want to try all 5 combinations freely across the UI.
3. **Approach C — Replace Light/Dark Themes with Wada Palettes:** Rejected because it removes the neutral Cotton Paper / Night Desk baseline.

## Design & Architecture
### 1. Header Control (`src/shared/PaperHeader.tsx`)
```text
Header Right Cluster: [Collections] [Backup] [Motif] [Colour ▾] [Night Desk]
                                                      ├─ Paper Default (neutral Cotton Paper)
                                                      ├─ #263 Terracotta & Slate   [■ ■ ■ ■]
                                                      ├─ #348 Olive & Plum         [■ ■ ■ ■]
                                                      ├─ #285 Peach & Seafoam      [■ ■ ■ ■]
                                                      ├─ #214 Indigo & Coral       [■ ■ ■ ■]
                                                      └─ #253 Plum & Apricot       [■ ■ ■ ■]
```

### 2. Curated Wada Vol. 1 Palettes (`src/shared/wadaPalettes.ts` + `src/index.css`)
Each palette keeps Light Mode surfaces calm and paper-light for effortless reading while using the vivid Vol. 1 tones for buttons, rules, tags, charts, and focus highlights:
1. **`#263` Terracotta & Slate** — Burnt Sienna (`#ae5224`), Pinkish Cinnamon (`#eeb480`), Turquoise Green (`#b5decc`), Slate (`#34454c`)
2. **`#348` Olive & Plum** — Deep Slate Olive (`#253122`), Cossack Green (`#437742`), Olive Buff (`#c1c494`), Cotinga Purple (`#501345`)
3. **`#285` Peach & Seafoam** — Peach Red (`#f15a30`), Burnt Sienna (`#ae5224`), Light Brown Drab (`#b59392`), Turquoise Green (`#b5decc`)
4. **`#214` Indigo & Coral** — Deep Indigo (`#051230`), Coral Red (`#f58e84`), Naples Yellow (`#fbe6a0`), Pale King's Blue (`#a7d4e4`)
5. **`#253` Plum & Apricot** — Cotinga Purple (`#501345`), Apricot Orange (`#f18f44`), Lemon Yellow (`#f9ee28`, softened for subtle badge fills), Slate (`#34454c`)

### 3. Layering & Persistence (`Strict 4-Layer Architecture`)
- `src/shared/useColourPalette.ts` reads/writes `"colour_palette"` via `getSetting` / `setSetting` (`src/db/repositories/settingsRepo.ts`), subscribes via `useDbSubscription(["settings"], ...)`, and sets `data-palette="<id>"` on `document.documentElement` (mirroring `usePaperTheme` and `useEndpaperSetting`).
- CSS token overrides live purely in `src/index.css` under `:root[data-palette="..."]` (and `:root[data-theme="dark"][data-palette="..."]` for Night Desk contrast).
- `src/features/widget/` also stays live-synced if both windows read `settingsRepo` / `useColourPalette`.

### 4. What Gets Tinted Across Components
- **Primary CTA buttons** (`+ Add Tracker`, `Save`, active tab/mode pills, `Migrate Selected`, modal primary submit): `--btn-primary-bg` & `--btn-primary-fg`.
- **Secondary buttons** (`Collections`, `Backup`, `Motif`, `Colour`, `Paper Sheet`, `View Graph`, date nav buttons): `--btn-secondary-bg`, `--btn-secondary-border`, `--btn-secondary-fg`.
- **Subtle paper wash & rules:** Gentle surface/border shift per palette in Light mode while preserving `>= 4.5:1` text contrast everywhere.
