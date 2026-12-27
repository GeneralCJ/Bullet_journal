import { describe, expect, it } from "vitest";
import { calculateDayScore } from "./dayScore";

describe("calculateDayScore", () => {
  it("returns neutral 0 when totalTasks is 0 and no override is set", () => {
    expect(
      calculateDayScore({ completedTasks: 0, totalTasks: 0, overrideScore: null })
    ).toEqual({
      score: 0,
      source: "auto",
      percent: null,
      completedTasks: 0,
      totalTasks: 0,
    });
  });

  it("assigns Deep Red (-2) for 0–25%", () => {
    expect(
      calculateDayScore({ completedTasks: 0, totalTasks: 4, overrideScore: null }).score
    ).toBe(-2);
    expect(
      calculateDayScore({ completedTasks: 1, totalTasks: 4, overrideScore: null }).score
    ).toBe(-2);
  });

  it("assigns Soft Red (-1) for 26–50% including exact 50%", () => {
    expect(
      calculateDayScore({ completedTasks: 1, totalTasks: 2, overrideScore: null }).score
    ).toBe(-1);
  });

  it("scores by the rounded percent so a displayed 50% never scores +1", () => {
    const r = calculateDayScore({ completedTasks: 1001, totalTasks: 2000, overrideScore: null });
    expect(r.percent).toBe(50);
    expect(r.score).toBe(-1);
  });

  it("flips to Soft Green (+1) for >50% up to 75%", () => {
    expect(
      calculateDayScore({ completedTasks: 101, totalTasks: 200, overrideScore: null }).score
    ).toBe(1);
    expect(
      calculateDayScore({ completedTasks: 3, totalTasks: 5, overrideScore: null })
    ).toEqual({
      score: 1,
      source: "auto",
      percent: 60,
      completedTasks: 3,
      totalTasks: 5,
    });
    expect(
      calculateDayScore({ completedTasks: 3, totalTasks: 4, overrideScore: null }).score
    ).toBe(1);
  });

  it("assigns Deep Green (+2) for 76–100%", () => {
    expect(
      calculateDayScore({ completedTasks: 4, totalTasks: 5, overrideScore: null }).score
    ).toBe(2);
  });

  it("honors manual override while preserving task percent", () => {
    expect(
      calculateDayScore({ completedTasks: 1, totalTasks: 5, overrideScore: 0 })
    ).toEqual({
      score: 0,
      source: "manual",
      percent: 20,
      completedTasks: 1,
      totalTasks: 5,
    });
  });
});
