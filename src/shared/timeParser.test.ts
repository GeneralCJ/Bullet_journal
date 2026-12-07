import { describe, expect, it } from "vitest";
import {
  extractCollectionTag,
  formatMinutes,
  formatTimeRange,
  parseRapidInput,
} from "./timeParser";

describe("parseRapidInput", () => {
  it("parses 12h time range without minutes", () => {
    expect(parseRapidInput("2pm-4pm Read book")).toEqual({
      entryType: "task",
      startTime: 840,
      endTime: 960,
      content: "Read book",
    });
  });

  it("parses 12h time range with minutes", () => {
    expect(parseRapidInput("2:30pm-4:15pm Study DSA")).toEqual({
      entryType: "task",
      startTime: 870,
      endTime: 975,
      content: "Study DSA",
    });
  });

  it("parses 24h time range", () => {
    expect(parseRapidInput("14:00-16:00 Deep work")).toEqual({
      entryType: "task",
      startTime: 840,
      endTime: 960,
      content: "Deep work",
    });
  });

  it("parses single point time with @ or am/pm", () => {
    expect(parseRapidInput("@18:30 Submit form")).toEqual({
      entryType: "task",
      startTime: 1110,
      endTime: null,
      content: "Submit form",
    });

    expect(parseRapidInput("6:30pm Submit form")).toEqual({
      entryType: "task",
      startTime: 1110,
      endTime: null,
      content: "Submit form",
    });
  });

  it("parses explicit t:, e:, n: prefixes combined with times", () => {
    expect(parseRapidInput("e: 10am-11am Dentist visit")).toEqual({
      entryType: "event",
      startTime: 600,
      endTime: 660,
      content: "Dentist visit",
    });

    expect(parseRapidInput("n: Felt focused after walk")).toEqual({
      entryType: "note",
      startTime: null,
      endTime: null,
      content: "Felt focused after walk",
    });

    expect(parseRapidInput("t: @9am Morning stretch")).toEqual({
      entryType: "task",
      startTime: 540,
      endTime: null,
      content: "Morning stretch",
    });
  });

  it("handles noon, midnight, and shared suffix ranges", () => {
    expect(parseRapidInput("12am-12:30am Journal")).toEqual({
      entryType: "task",
      startTime: 0,
      endTime: 30,
      content: "Journal",
    });

    expect(parseRapidInput("12pm Lunch")).toEqual({
      entryType: "task",
      startTime: 720,
      endTime: null,
      content: "Lunch",
    });

    expect(parseRapidInput("11-1pm Interview block")).toEqual({
      entryType: "task",
      startTime: 660,
      endTime: 780,
      content: "Interview block",
    });
  });

  it("does not misparse numeric quantities as time blocks", () => {
    expect(parseRapidInput("3-4 chapters of OS")).toEqual({
      entryType: "task",
      startTime: null,
      endTime: null,
      content: "3-4 chapters of OS",
    });

    expect(parseRapidInput("15 pushups")).toEqual({
      entryType: "task",
      startTime: null,
      endTime: null,
      content: "15 pushups",
    });
  });
});

describe("formatMinutes & formatTimeRange", () => {
  it("formats 24h and 12h minutes", () => {
    expect(formatMinutes(840)).toBe("14:00");
    expect(formatMinutes(840, "12h")).toBe("2:00 PM");
    expect(formatMinutes(0, "12h")).toBe("12:00 AM");
    expect(formatMinutes(720, "12h")).toBe("12:00 PM");
  });

  it("formats time ranges cleanly", () => {
    expect(formatTimeRange(840, 960)).toBe("14:00–16:00");
    expect(formatTimeRange(1110, null)).toBe("18:30");
    expect(formatTimeRange(null, null)).toBeNull();
  });
});

describe("extractCollectionTag", () => {
  it("extracts #Tag without disturbing leading time syntax", () => {
    expect(extractCollectionTag("2pm-4pm Solve DP trees #DSA")).toEqual({
      cleanedText: "2pm-4pm Solve DP trees",
      tagName: "DSA",
    });

    expect(extractCollectionTag("e: #Cohort Live session")).toEqual({
      cleanedText: "e: Live session",
      tagName: "Cohort",
    });

    expect(extractCollectionTag("Read chapter 3")).toEqual({
      cleanedText: "Read chapter 3",
      tagName: null,
    });
  });
});
