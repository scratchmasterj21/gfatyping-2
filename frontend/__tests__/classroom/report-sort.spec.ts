import { describe, expect, it } from "vitest";

import { sortReportRows } from "../../src/ts/classroom/progress-pdf";
import type { StudentProgressRow } from "../../src/ts/classroom/assignments";
import { GRADE_GOALS } from "../../src/ts/constants/grade-goals";

const row = (uid: string, name: string, lessons: number) =>
  ({
    uid,
    name,
    classId: "G4A",
    lessonsCompleted: lessons,
    lessonStars: 0,
  }) as StudentProgressRow;
const tests = (wpm: number, acc: number) =>
  [1, 2, 3].map((timestamp) => ({ wpm, acc, timestamp }));
const act = (wpm: number, acc: number) => ({
  testsTaken: 3,
  avgWpm: wpm,
  avgAcc: acc,
  timeTypingSeconds: 90,
  goalTests: tests(wpm, acc),
});

// G4: meets 15, exceeds 20, acc 90
const rows = [
  row("a", "Ann", 3),
  row("b", "Ben", 9),
  row("c", "Cal", 5),
  row("d", "Dee", 1),
];
const activity = {
  a: act(18, 95), // meets
  b: act(25, 80), // fast but low accuracy -> not yet
  c: act(22, 93), // exceeds
};
const order = (sort: Parameters<typeof sortReportRows>[4]) =>
  sortReportRows(rows, activity, "G4A", GRADE_GOALS, sort).map((r) => r.name);

describe("sortReportRows", () => {
  it("sorts by name, goal, speed and lessons", () => {
    expect(order("name")).toEqual(["Ann", "Ben", "Cal", "Dee"]);
    expect(order("goal")).toEqual(["Cal", "Ann", "Ben", "Dee"]);
    expect(order("speed")).toEqual(["Ben", "Cal", "Ann", "Dee"]);
    expect(order("lessons")).toEqual(["Ben", "Cal", "Ann", "Dee"]);
  });
});
