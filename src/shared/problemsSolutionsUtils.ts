import type { Entry } from "../db/types";

export interface ProblemSolutionRow {
  key: string;
  problem: string;
  fix: string;
}

const ARROW = /\s*(?:->|→)\s*/;

export function parseProblemsSolutions(text: string): ProblemSolutionRow[] {
  const rows: ProblemSolutionRow[] = [];
  const lines = text.split(/\r?\n/);
  let idx = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const match = ARROW.exec(line);
    if (!match) {
      rows.push({ key: `row-${idx++}`, problem: line, fix: "" });
    } else {
      const problem = line.slice(0, match.index).trim();
      const fix = line.slice(match.index + match[0].length).trim();
      rows.push({ key: `row-${idx++}`, problem, fix });
    }
  }
  return rows;
}

export function serializeProblemsSolutions(rows: ProblemSolutionRow[]): string {
  const out: string[] = [];
  for (const row of rows) {
    const p = row.problem.replace(/\s+/g, " ").trim();
    const f = row.fix.replace(/\s+/g, " ").trim();
    if (!p && !f) continue;
    if (p && f) out.push(`${p} -> ${f}`);
    else if (p) out.push(p);
    else out.push(`-> ${f}`);
  }
  return out.join("\n");
}

export function splitArrowInput(
  value: string
): { problem: string; fix: string } | null {
  const match = ARROW.exec(value);
  if (!match) return null;
  return {
    problem: value.slice(0, match.index).trim(),
    fix: value.slice(match.index + match[0].length).trim(),
  };
}

export function normalizeTaskText(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isFixAlreadyTask(fix: string, tasks: Entry[]): boolean {
  const needle = normalizeTaskText(fix);
  if (!needle) return false;
  return tasks.some(
    (t) =>
      t.deleted_at === null &&
      t.entry_type === "task" &&
      t.status !== "dropped" &&
      normalizeTaskText(t.content) === needle
  );
}
