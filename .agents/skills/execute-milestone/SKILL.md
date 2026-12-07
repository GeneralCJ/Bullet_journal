---
name: execute-milestone
description: Executes a single numbered milestone plan from docs/plans/ cleanly with Implementation Plan review, verification checks, and a walkthrough summary. Use whenever the user asks to build or implement M1, M2, M3, M4, M5, M6, M7, or any future M8+ milestone.
---

# Execute Milestone Skill

Follow this exact sequence whenever implementing a milestone from `docs/plans/`:

## Step 1: Gather Context (Do Not Skip)
1. Read `GEMINI.md`.
2. Read the target milestone file in `docs/plans/` (e.g., `docs/plans/01-m1-foundation-daily-log.md` or `docs/plans/08-m8-<feature>.md`).
3. Read `.agents/rules/architecture-db.md` and `.agents/rules/paper-design-system.md`.
4. Inspect existing files in `src/` and `src-tauri/` to ensure incremental integration with prior milestones.

## Step 2: Plan First
1. Generate a clear **Implementation Plan** artifact listing:
   - Exact files to create or modify.
   - Any new npm or Cargo packages to install.
   - Any new SQLite migration (`00N_*.sql`) and Rust capability permissions required.
   - Verification steps to prove the milestone works.
2. Wait for user approval before writing code unless the user explicitly instructed to auto-proceed.

## Step 3: Implement Strictly Within Milestone Scope
- Do NOT pull features from later milestones into the current milestone.
- Enforce 4-layer separation (`UI -> Hooks -> Repositories -> DB Client`).
- Ensure every repository write emits `db-changed`.
- Apply Paper-First Design System tokens (`--paper-*`, `--ink-*`, tabular mono for numbers/times).

## Step 4: Verify Before Finishing
Run these checks and fix every error before reporting completion:
1. TypeScript check: `npx tsc --noEmit`
2. Frontend production bundle check: `npm run build`
3. Rust compilation check (when `src-tauri/` was touched): `cargo check --manifest-path src-tauri/Cargo.toml`
4. Verify no `localStorage` usage was introduced for app data or OAuth tokens.

## Step 5: Deliver Walkthrough Artifact
Summarize:
- Files created/modified.
- Manual smoke-test steps the user should run in `npm run tauri dev`.
- Any edge cases or follow-up notes for future milestones.
