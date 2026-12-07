---
name: audit-architecture
description: Runs a read-only architecture and hygiene audit across the repository to catch drift before it becomes technical debt. Use after completing 2-3 milestones or adding custom features.
---

# Audit Architecture Skill

Inspect the codebase (do NOT modify files unless the user explicitly asks to fix findings) and report pass/fail with exact file paths and line numbers for each check:

1. **4-Layer Separation:** Verify zero imports of `@tauri-apps/plugin-sql` or raw SQL strings inside `src/features/` or `src/shared/`. All SQL must live in `src/db/`.
2. **Zero Browser Storage Leaks:** Search `src/` for `localStorage`, `sessionStorage`, or `indexedDB`. Flag any occurrence storing app data or tokens.
3. **Sync-Ready Schema & Soft Deletes:** Verify every table in `src-tauri/migrations/*.sql` (except `app_settings`) uses `id TEXT PRIMARY KEY` (no `AUTOINCREMENT`), `created_at`, `updated_at`, and `deleted_at`. Check all `SELECT` queries in `src/db/repositories/` for missing `deleted_at IS NULL` filters.
4. **Migration Integrity:** Verify no `PRAGMA journal_mode = WAL` appears inside `src-tauri/migrations/*.sql` and all migration files are registered sequentially in `src-tauri/src/lib.rs`.
5. **Cross-Window Sync:** Verify every mutating function in `src/db/repositories/` calls `emitDbChanged(...)` and `src-tauri/capabilities/default.json` includes both `"main"` and `"widget"`.
6. **Paper Design Discipline:** Scan `src/features/` and `src/shared/` for hardcoded bright/neon Tailwind colors (e.g., `bg-green-500`, `bg-red-500`, `bg-blue-600`, `#000000`) instead of Fine Stationery CSS variables (`--paper-*`, `--ink-*`).
7. **Build Health:** Run `npx tsc --noEmit` and `cargo check --manifest-path src-tauri/Cargo.toml`.

Output a compact Markdown table of **Pass / Fail** findings followed by prioritized fix actions.
