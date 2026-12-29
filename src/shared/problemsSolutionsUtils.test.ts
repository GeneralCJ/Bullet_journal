import { describe, expect, it } from "vitest";
import type { Entry } from "../db/types";
import {
  isFixAlreadyTask,
  parseProblemsSolutions,
  serializeProblemsSolutions,
  splitArrowInput,
} from "./problemsSolutionsUtils";

const baseTask: Entry = {
  id: "t1",
  collection_id: null,
  scope: "monthly",
  log_date: "2026-12",
  original_date: "2026-12",
  entry_type: "task",
  status: "open",
  migrated_count: 0,
  start_time: null,
  end_time: null,
  content: "Leave charger outside bedroom",
  sort_order: 0,
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
  deleted_at: null,
};

describe("problemsSolutionsUtils", () => {
  it("parses ASCII and unicode arrows, preserving extra arrows in fix", () => {
    expect(
      parseProblemsSolutions("Late phone use -> leave charger outside bedroom.")
    ).toEqual([
      {
        key: "row-0",
        problem: "Late phone use",
        fix: "leave charger outside bedroom.",
      },
    ]);
    expect(parseProblemsSolutions("Tired → Sleep earlier")[0]).toMatchObject({
      problem: "Tired",
      fix: "Sleep earlier",
    });

    const multi = parseProblemsSolutions("a -> b -> c");
    expect(multi[0]).toMatchObject({ problem: "a", fix: "b -> c" });
    expect(serializeProblemsSolutions(multi)).toBe("a -> b -> c");
  });

  it("handles partial lines, CRLF, blank lines, and round-trips cleanly", () => {
    const parsed = parseProblemsSolutions("-> fix\r\n\r\nproblem ->\njust a note");
    expect(parsed.map((r) => [r.problem, r.fix])).toEqual([
      ["", "fix"],
      ["problem", ""],
      ["just a note", ""],
    ]);
    expect(serializeProblemsSolutions(parsed)).toBe(
      "-> fix\nproblem\njust a note"
    );
    expect(
      serializeProblemsSolutions([
        { key: "1", problem: "  ", fix: "" },
        { key: "2", problem: "P", fix: "F" },
      ])
    ).toBe("P -> F");
    expect(splitArrowInput("Late phone->charger")).toEqual({
      problem: "Late phone",
      fix: "charger",
    });
  });

  it("detects existing matching tasks ignoring case/whitespace/dropped", () => {
    expect(isFixAlreadyTask("  leave   charger OUTSIDE bedroom ", [baseTask])).toBe(
      true
    );
    expect(
      isFixAlreadyTask("Leave charger outside bedroom", [
        { ...baseTask, status: "dropped" },
      ])
    ).toBe(false);
    expect(isFixAlreadyTask("", [baseTask])).toBe(false);
  });
});
