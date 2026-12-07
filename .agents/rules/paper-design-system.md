---
trigger: glob
globs: "**/src/features/**, **/src/shared/**, **/src/**/*.css, **/src/App.tsx"
description: Fine Stationery / Editorial Paper visual design system tokens, typography, ink heatmap colors, and notebook layout rules.
---

# Paper-First Design System ("Fine Stationery" Aesthetic)

## 1. Core Philosophy (What Makes Digital Paper Good vs. Bad)
- **DO:** Warm cotton-paper surfaces, crisp `1px` hairline rules, generous notebook whitespace, refined serif headers paired with scannable sans-serif bullets, tactile ink strikethroughs, and muted stationery-ink colors.
- **DO NOT:** Heavy raster paper-grain PNGs that hurt contrast, fake spiral bindings wasting screen width, handwriting/cursive fonts that ruin scanning speed, page-flip animations, or neon SaaS gradients/glows.

## 2. Color Tokens (CSS Custom Properties in `src/index.css`)
### Light Mode (Default — Warm Cotton Paper)
- `--paper-bg`: `#FAF7F2` (primary page canvas)
- `--paper-surface`: `#F4EFE6` (sidebar, secondary panes, cards, modal shells)
- `--paper-elevated`: `#FFFDF9` (active inputs, focused cards, popover sheets)
- `--paper-rule`: `#E4DCCE` (hairline notebook rules, table borders)
- `--paper-rule-strong`: `#CFC5B4` (box dividers, 8-box weekly grid borders)
- `--ink-primary`: `#1F1D1A` (main text — warm charcoal, never `#000000`)
- `--ink-secondary`: `#5E584F` (subtitles, dates, secondary labels)
- `--ink-muted`: `#968E82` (placeholders, week numbers, completed/dropped items)
- `--ink-accent`: `#2B4C7E` (fountain-pen navy for active tabs, focus rings, links)

### Dark Mode (Optional Toggle — "Night Desk / Ink Paper")
- `--paper-bg`: `#191715`
- `--paper-surface`: `#221F1C`
- `--paper-elevated`: `#2B2723`
- `--paper-rule`: `#36312B`
- `--paper-rule-strong`: `#4B443C`
- `--ink-primary`: `#EFE8DC`
- `--ink-secondary`: `#B6ADA0`
- `--ink-muted`: `#7C7469`
- `--ink-accent`: `#7BA4D9`

### Day Quality Heatmap Palette (Stationery Ink — Never Neon)
- `score = -2` (Deep Red / Wasted `0-25%`): `#B84A39` (dark mode `#9E3E30`)
- `score = -1` (Soft Red / Off-track `26-50%`): `#E5A99C` (dark mode `#6E3830`)
- `score = 0` (Neutral / Rest / No tasks): `#DDD6CA` (dark mode `#35302A`)
- `score = +1` (Soft Green / Decent `51-75%`): `#A9CBAF` (dark mode `#34543D`)
- `score = +2` (Deep Green / Strong `76-100%`): `#2F6F4E` (dark mode `#3E8C63`)

## 3. Typography (100% Offline via `@fontsource-variable/*`)
- **Editorial Serif (`--font-serif`):** `Newsreader Variable`, Georgia, serif -> Page titles, Month names (`January -> 1st Month`), Date headers, Weekly Review titles.
- **Clean Sans (`--font-sans`):** `Inter Variable`, system-ui, sans-serif -> Bullet items, notes, buttons, habit labels.
- **Tabular Mono (`--font-mono`):** `JetBrains Mono Variable`, ui-monospace, monospace -> Time blocks (`14:00-16:00`), weight (`74.2 kg`), countdowns (`120d left`), `1-31` date margin, supplement timestamps (`08:15`). Always apply `font-variant-numeric: tabular-nums`.

## 4. Tactile Paper Micro-Details
- **Subtle Dot-Grid Utility (`.paper-dots`):** Optional ultra-faint `20px` CSS `radial-gradient` (`rgba(31, 29, 26, 0.08)` in light mode) on Future Log and Monthly Log margins—zero image assets.
- **Ruled Bullet Rows (`.paper-row`):** `border-bottom: 1px solid var(--paper-rule)` with crisp vertical alignment and zero heavy drop shadows.
- **Bullet Signifiers (Authentic to User's Notebook):**
  - Open task: `•` (solid ink dot)
  - Completed task: `×` (crisp ink cross + smooth horizontal ink-strike on text + muted opacity)
  - Migrated task: `>` (carried forward arrow)
  - Dropped task: `—` (muted strikethrough)
  - Event: `○` (open circle)
  - Note: `–` (dash)
  - Weekly Goal: `*` (asterisk)
- **Widget Aesthetic:** Looks like an index card / sticky notepad pinned to the desktop (`--paper-elevated` background, `1px solid var(--paper-rule-strong)` border, subtle `shadow-lg`, crisp drag bar at top).
