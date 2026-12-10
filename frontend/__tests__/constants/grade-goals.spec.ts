import { describe, expect, it } from "vitest";

import {
  GRADE_GOALS,
  checkGoal,
  goalForClass,
  isGoalTest,
  parseGradeGoals,
} from "../../src/ts/constants/grade-goals";

const g3 = GRADE_GOALS.G3; // meets 10, exceeds 15, acc 90
const t = (wpm: number, acc: number, timestamp: number) => ({
  wpm,
  acc,
  timestamp,
});

describe("checkGoal", () => {
  it("is none without tests", () => {
    expect(checkGoal([], g3).status).toBe("none");
  });

  it("uses the middle of the latest 3 tests", () => {
    const c = checkGoal(
      [t(5, 95, 1), t(30, 95, 5), t(11, 95, 3), t(12, 95, 4)],
      g3,
    );
    // latest 3 by time: 11, 12, 30 -> middle 12
    expect(c.tests).toBe(3);
    expect(c.wpm).toBe(12);
    expect(c.status).toBe("meets");
  });

  it("one lucky run does not exceed", () => {
    expect(checkGoal([t(9, 95, 1), t(40, 95, 2), t(9, 95, 3)], g3).status).toBe(
      "notYet",
    );
  });

  it("needs the accuracy too", () => {
    expect(
      checkGoal([t(20, 80, 1), t(20, 85, 2), t(20, 88, 3)], g3).status,
    ).toBe("notYet");
    expect(
      checkGoal([t(20, 92, 1), t(20, 95, 2), t(20, 96, 3)], g3).status,
    ).toBe("exceeds");
  });

  it("works with fewer than 3 tests", () => {
    const c = checkGoal([t(10, 90, 1), t(12, 94, 2)], g3);
    expect(c.tests).toBe(2);
    expect(c.wpm).toBe(11);
    expect(c.status).toBe("meets");
  });

  it("shows growth from the first 3 tests", () => {
    const c = checkGoal(
      [t(6, 90, 1), t(8, 90, 2), t(7, 90, 3), t(12, 90, 4), t(13, 90, 5)],
      g3,
    );
    expect(c.startWpm).toBe(7);
    expect(c.wpm).toBe(12);
    expect(checkGoal([t(6, 90, 1), t(8, 90, 2)], g3).startWpm).toBeUndefined();
  });
});

it("status matches the rounded numbers shown", () => {
  // 19.6 wpm and 89.6% show as 20 wpm and 90% -> exceeds
  const c = checkGoal(
    [t(19.6, 89.6, 1), t(19.6, 89.6, 2), t(19.6, 89.6, 3)],
    GRADE_GOALS.G4,
  );
  expect(c.wpm).toBe(20);
  expect(c.acc).toBe(90);
  expect(c.status).toBe("exceeds");
});

describe("isGoalTest", () => {
  it("only standard English timed tests", () => {
    expect(isGoalTest({ mode: "time", language: "english" })).toBe(true);
    expect(isGoalTest({ mode: "time" })).toBe(true);
    expect(isGoalTest({ mode: "words", language: "english" })).toBe(false);
    expect(isGoalTest({ mode: "time", language: "spanish" })).toBe(false);
    expect(isGoalTest({ mode: "time", bailedOut: true })).toBe(false);
    expect(isGoalTest({ mode: "time", funbox: ["mirror"] })).toBe(false);
    expect(isGoalTest({ mode: "time", funbox: [] })).toBe(true);
  });
});

describe("parseGradeGoals", () => {
  it("falls back to defaults and keeps exceeds >= meets", () => {
    const goals = parseGradeGoals({
      G2: { meets: 8, exceeds: 6, acc: 88 },
      G4: { meets: "x" },
      G9: { meets: 1 },
    });
    expect(goals.G2).toEqual({ meets: 8, exceeds: 8, acc: 88 });
    expect(goals.G4).toEqual(GRADE_GOALS.G4);
    expect(parseGradeGoals(null)).toEqual(GRADE_GOALS);
  });

  it("finds the goal by class id", () => {
    expect(goalForClass("G5B")).toEqual(GRADE_GOALS.G5);
    expect(goalForClass("")).toBeUndefined();
  });
});
