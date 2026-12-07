---
name: plan-new-feature
description: Self-serve feature architect for this repo. Use whenever the user pitches a new feature, screen, tracker capability, or workflow idea (e.g., Pomodoro timer, exam syllabus tracker, AI weekly review, notifications, mobile sync). Critiques flaws honestly, asks clarifying questions, checks sync/SQLite/paper/widget invariants, and writes the next numbered docs/plans/0N-mN-<slug>.md milestone file without modifying application code.
---

# Plan New Feature Skill (Self-Serve Architect)

## Goal
Turn any future feature idea into a battle-tested, architecture-safe milestone plan (`docs/plans/08-m8-<slug>.md`, `09-...`) inside Antigravity—so the user never needs an external architect and new features never introduce bottlenecks or break existing milestones.

## Operating Posture (Mandatory)
- **Be direct and unfiltered.** Before agreeing with an idea, identify its weak points, UX friction, data-model traps, or scope bloat plainly. Do not pad responses with compliments ("great idea!").
- **Do NOT write application code during this skill.** This skill ONLY produces a reviewed design and saves the numbered plan file in `docs/plans/` (plus updates `docs/plans/00-master-roadmap.md`). Actual implementation happens in a fresh chat via `/plan /execute-milestone`.

## Step 1: Audit Existing Repo State First
Before asking questions or proposing designs, inspect:
1. `GEMINI.md`
2. `.agents/rules/architecture-db.md` and `.agents/rules/paper-design-system.md`
3. `docs/plans/` (find the highest existing milestone number so the new one increments cleanly, e.g. `08-m8-...`)
4. `src-tauri/migrations/` (find the highest migration number `00N_*.sql`)
5. `src/db/types.ts` and `src/features/` (verify what already exists so nothing is duplicated)

## Step 2: Critique & Requirements Interview (Pause for User Answers)
Present a concise response with two parts:
1. **Honest Technical & UX Critique (2–4 bullets max):** Flag any flaw in the proposed idea (e.g., breaks offline-first speed, duplicates an existing table, clutters the 3-tab layout, hurts the 340px mini-widget, or breaks future multi-device sync). Recommend the cleanest fix.
2. **Targeted Clarifying Questions (only what actually changes the design — max 4 questions):** Ask only genuinely unresolved product/behavior questions (e.g., Does this appear in the Desktop Mini-Widget? Does it feed the Day Quality score? Does it need 1M/6M/1Y graphs?).

**STOP and wait for the user's answers before generating the milestone file** (unless the user already answered every detail explicitly and said "no questions, write the plan").

## Step 3: Run the 7-Point Anti-Bottleneck Checklist
Once requirements are clear, verify every point before writing the plan:
1. **Reuse before adding tables:** Can this live in `trackers.config_json`, `app_settings`, or a new `entries.scope` instead of creating unnecessary tables?
2. **Append-only sync-ready migration:** If a new table or column IS needed, specify `src-tauri/migrations/00N_<slug>.sql` (next sequential number, NEVER editing `001_init.sql` or prior migrations). Every new synced table MUST include `id TEXT PRIMARY KEY` (UUID), `created_at`, `updated_at`, `deleted_at`, and indexes with `WHERE deleted_at IS NULL`. Never put `PRAGMA journal_mode = WAL` in migrations.
3. **4-Layer boundary:** Specify the exact repository (`src/db/repositories/<domain>Repo.ts`), feature folder (`src/features/<slug>/`), and zero SQL inside UI components.
4. **Cross-window sync & Widget impact:** Define the `db-changed` domain event so `"main"` and `"widget"` stay live-synced. Explicitly state whether the feature touches `"widget"` (`340x520`).
5. **Tauri v2 capabilities & desktop guards:** List any new plugin permissions required in `src-tauri/capabilities/default.json` for BOTH `["main", "widget"]` and guard desktop-only Rust crates with `#[cfg(desktop)]`.
6. **Non-blocking & Backup compatibility:** Confirm live interactions stay 100% local SQLite (no UI-blocking network calls). If new tables are added, update M6's backup validation check if required, and note that `VACUUM INTO` automatically captures all SQLite tables cleanly.
7. **Paper-First UI fit:** Confirm how the feature uses `--paper-*` / `--ink-*` tokens, offline fonts (`Newsreader` / `Inter` / `JetBrains Mono`), and avoids cluttering the 3 primary top tabs (`Future Log | Monthly Log | Daily Log`).

## Step 4: Write the Plan File & Update Roadmap
1. Read `references/milestone-template.md` inside this skill folder and follow its exact structure.
2. Write `docs/plans/<NN>-m<N>-<slug>.md`.
3. Append the new milestone row and starter command to `docs/plans/00-master-roadmap.md`.
4. Only update `GEMINI.md` if the feature introduces a new core folder, permanent tech dependency, or global invariant.

## Step 5: Handoff to Execution
End by giving the user:
- The saved plan file path.
- Recommended Gemini 4 Hydrogen thinking level (`High` if touching Rust/SQLite migrations/Tauri permissions; `Medium` if pure React UI/charts).
- The exact copy-paste command to run in a **fresh Antigravity chat**:
  `/plan /execute-milestone @docs/plans/<NN>-m<N>-<slug>.md`
