# Milestone <N>: <Feature Title>

## Goal
<1–2 crisp sentences stating what this milestone ships and how it fits the Paper Bullet Journal without bloating the core workflow.>

## Non-Goals (Scope Guard)
- <Explicitly list what is NOT being built in this milestone to prevent scope creep.>

## 1. Dependencies & Tauri v2 Capabilities
- **npm packages:** <None, or exact packages>
- **Cargo crates / Tauri plugins:** <None, or exact crates + `#[cfg(desktop)]` note>
- **Capabilities (`src-tauri/capabilities/default.json`):** <None, or exact new permissions for `["main", "widget"]`>

## 2. Database Changes (Sync-Ready & Append-Only)
- **Migration:** <"None — reuses existing tables" OR `src-tauri/migrations/00N_<slug>.sql` registered as `version: N` in `src-tauri/src/lib.rs`>
- Include full `CREATE TABLE` / `ALTER TABLE` SQL with `id TEXT PRIMARY KEY`, `created_at`, `updated_at`, `deleted_at`, and filtered indexes (`WHERE deleted_at IS NULL`). Never include `PRAGMA journal_mode = WAL`.
- **Types (`src/db/types.ts`):** List new/updated TypeScript interfaces.

## 3. Data Layer & Cross-Window Sync
- **Repository (`src/db/repositories/<domain>Repo.ts`):** List every query and mutation function (parameterized `$1, $2` only).
- **Events (`src/db/events.ts`):** State which `db-changed` domain(s) are emitted and subscribed to.

## 4. UI & Paper-First Design (`src/features/<slug>/`)
- **Entry Point:** Where the user opens this feature without crowding `Future Log | Monthly Log | Daily Log`.
- **Components:** List exact files and user interactions.
- **Paper Tokens:** Note serif/sans/tabular-mono usage, ruled lines, and Light Cotton + Night Desk compatibility.
- **Desktop Mini-Widget (`340x520`) Impact:** <None, or exact compact widget addition>.

## 5. Edge Cases & Failure Modes
- <Offline behavior, empty states, Windows path/focus quirks, backup/restore impact.>

## Done Criteria (Manual Smoke Tests on Windows)
- [ ] `npx tsc --noEmit`, `npm run build`, and `cargo check --manifest-path src-tauri/Cargo.toml` pass with zero errors.
- [ ] <Concrete end-to-end test 1>
- [ ] <Concrete end-to-end test 2>
- [ ] Data persists across full app restarts and syncs live between `"main"` and `"widget"` (if applicable).
