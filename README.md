<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="BuJo Paper Journal Icon" width="96" height="96" />
  <h1>BuJo — Paper-First Bullet Journal, Habit Engine &amp; Focus Companion</h1>
  <p>
    <strong>A fast, 100% local-first desktop Bullet Journal built to remove the friction of daily journaling, habit tracking, and deep-work Pomodoro deadlines.</strong>
  </p>
  <p>
    <a href="https://github.com/GeneralCJ/Bullet_journal/releases"><img src="https://img.shields.io/badge/Download-Windows%20Installer-2B4C7E?style=for-the-badge" alt="Download Windows Installer" /></a>
    <img src="https://img.shields.io/badge/Tauri%20v2-React%20%2B%20Rust-1F2421?style=for-the-badge" alt="Tauri v2 React Rust" />
    <img src="https://img.shields.io/badge/Storage-100%25%20Local%20SQLite-2E6F40?style=for-the-badge" alt="Local SQLite" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-5E584F?style=for-the-badge" alt="MIT License" /></a>
  </p>
</div>

---

## Why BuJo?

Paper notebooks feel calm and focused, but flipping back through months, computing habit consistency, and tracking deep-work hours by hand takes effort. SaaS productivity tools, on the other hand, are noisy, cloud-locked, and full of distractions.

**BuJo** brings the exact structure of a paper Bullet Journal to your laptop:
- **Zero accounts, zero telemetry, 100% offline** — your journal, habits, and study logs live in a single local SQLite file (`bujo.db`) on your machine.
- **Zero-friction Pin Bar (`340×520`)** — dock a slim always-on-top index card to any edge or corner of your screen (`Alt+Shift+B` or System Tray) so you never lose focus opening a full window.
- **Paper-first typography & palettes** — warm cotton-paper surfaces, crisp hairline rules, Night Desk dark mode, Wada Sanzo colour palettes, and optional subtle endpaper art.

---

## Screenshots

### Weekly Spread & Pinned Desktop Companion (`340×520`)
| 8-Box Weekly Spread & WNDT | Pinned Desktop Widget + Pomodoro Bar |
| :---: | :---: |
| <img src="docs/screenshots/weekly-spread.png" alt="BuJo 8-Box Weekly Spread and WNDT" width="600" /> | <img src="docs/screenshots/desktop-widget.png" alt="BuJo Pinned 340x520 Desktop Companion" width="240" /> |

### Habits, Day Quality & Focus Clock
| Habits & Avoid Tracking (`6M` Heatmap) | Day Quality & Focus Hours |
| :---: | :---: |
| <img src="docs/screenshots/habits-heatmaps.png" alt="BuJo Habits and Streaks Heatmap" /> | <img src="docs/screenshots/day-quality.png" alt="BuJo Day Quality Heatmap" /> |

<div align="center">
  <p><strong>Pomodoro Focus Clock — Native Acoustic Bells &amp; Study Log</strong></p>
  <img src="docs/screenshots/focus-clock.png" alt="BuJo Pomodoro Focus Clock" width="760" />
</div>

---

## Core Features

### 1. Bullet Journal Notebook Spreads
- **Future Log:** 12-month `Su–Sa` mini calendars with ISO week numbers, monthly milestones, and theme notes. Automatically scrolls to your current month on open.
- **Monthly Log:** `1–31` vertical date strip, monthly focus, *Problems → Solution* reflection prompts, and recurring reminders.
- **Daily Log & Weekly Spread:** Launches straight into the **8-box Weekly Spread** (with a 1-click toggle to **Today** split view), time-blocked rapid entry (`2pm-4pm Read book`), unfinished-task migration, and expandable **Why Not Done Today (WNDT)** boxes.
- **Enter-to-Save Discipline:** Text inputs commit cleanly when you press **Enter** (and exit focus back to the mouse pointer), avoiding accidental partial saves while typing.

### 2. 6-Type Habit, Metric & Avoid-Habit Engine
- Track **6 metric types**: `boolean`, `count`, `number`, `time`, `duration`, and multi-item `stack` (with exact timestamps for supplements/stacks).
- **Avoid Habits:** Dedicated support for habits you want to stay clear of (e.g., alcohol, junk food, doomscrolling) alongside positive daily habits.
- **1M / 3M / 6M / 1Y Heatmaps & Charts:** Segregated monthly heatmaps with clean spacing and visual progress charts.

### 3. Day Quality & Focus Analytics
- Dedicated **Day Quality** page (`1M | 3M | 6M | 1Y`) combining daily task completion, manual rest/override scores, WNDT notes, and total **Pomodoro Focus Hours & Rounds**.
- Hover any square to inspect exact completion %, logged focus duration, and WNDT summary; click any day to jump straight to that date in Daily Log.

### 4. Background Pomodoro Focus Clock & Native Bells
- **Authoritative Rust Wall-Clock Timer:** Runs accurately in the background when minimized or docked to the Pin Bar; clicking **`X`** exits the app immediately.
- **Custom Durations & Modes:** Set custom Focus & Break minutes (persisted across restarts), add an optional Focus Tag (e.g. `Reasoning`), and toggle between **Auto Loop (Focus ↔ Break)** and **Timer Only**.
- **Finish Early & Log:** Stop after at least 1 minute and click **Finish Early & Log** to credit actual focus minutes to **Hours Studied** without inflating **Completed Rounds**.
- **Offline Acoustic Bell Chimes:** Synthesized multi-harmonic WAV chimes played natively on Windows (`winmm`) plus Web Audio fallback, with 4 selectable styles: **Desk Bell**, **Singing Bowl**, **Zen Chime**, and **Gentle Bell**.

### 5. Desktop Pin Bar (`340×520`), Tray & Autostart
- Toggle anytime with **`Alt+Shift+B`** or the Windows System Tray icon.
- Dock to **Left, Right, TL, TR, BL, BR**, or drag anywhere with remembered custom coordinates.
- Expand smoothly between the compact Pin Bar and the full journal (never cluttering both windows at once).
- Optional **Launch on Startup** prompt opens directly into the low-friction pinned widget.

### 6. Atomic Local Backup & Restore
- Export and restore complete snapshots safely using SQLite `VACUUM INTO` without copying open WAL files.

---

## Download & Install (Windows & macOS)

1. Go to the **[Releases](https://github.com/GeneralCJ/Bullet_journal/releases)** page.
2. Download the installer for your system:
   - **Windows (x64):** **`BuJo_0.1.0_x64-setup.exe`** (~4.3 MB) or `.msi`
   - **macOS (Apple Silicon M1/M2/M3/M4):** **`BuJo_0.1.0_aarch64.dmg`**
   - **macOS (Intel):** **`BuJo_0.1.0_x64.dmg`**
3. Install & open:
   - **Windows:** Run the installer. *(If SmartScreen appears for an unsigned binary, click **More info → Run anyway**.)*
   - **macOS:** Open the `.dmg` and drag **BuJo** into **Applications**. *(Because the app isn't Apple-notarized yet, if macOS says it can't be verified or is damaged, run `xattr -cr /Applications/BuJo.app` in Terminal once, or Right-click → **Open**.)*

> Release installers for both **Windows** and **macOS (Apple Silicon + Intel)** are built automatically via [GitHub Actions](.github/workflows/release.yml).

---

## Build From Source

### Prerequisites
- [Node.js](https://nodejs.org/) (v20+)
- [Rust & Cargo](https://rustup.rs/)
- [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/) (WebView2 & C++ Build Tools on Windows; Xcode Command Line Tools on macOS)

### Commands

```bash
# 1. Clone the repository
git clone https://github.com/GeneralCJ/Bullet_journal.git
cd Bullet_journal

# 2. Install frontend dependencies
npm install

# 3. Run in development mode (launches Vite + Tauri desktop window)
npm run tauri dev

# 4. Run frontend + Rust test suites
npm test
cargo test --manifest-path src-tauri/Cargo.toml --lib

# 5. Build production desktop installer
npm run tauri build
```

---

## Tech Stack

- **Desktop Shell:** [Tauri v2](https://v2.tauri.app/) (Rust, System Tray, Global Shortcuts, Autostart, Single Instance)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Database:** Local SQLite (`@tauri-apps/plugin-sql` + atomic Rust `rusqlite` / `sqlx` snapshot backup)
- **Visualizations & Audio:** Recharts, custom CSS Grid heatmaps, offline Fontsource variable fonts (`Newsreader`, `Inter`, `JetBrains Mono`), native `winmm` WAV bell synthesizer + Web Audio fallback

---

## Contributing & License

Contributions, bug reports, and ideas are welcome! Open an issue or pull request on [GitHub](https://github.com/GeneralCJ/Bullet_journal).

Released under the **[MIT License](LICENSE)**.
