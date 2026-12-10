import { describe, expect, it } from "vitest";

import {
  MISSION_CATEGORIES,
  missionBonusFor as serverBonus,
  nextMissionStreak,
} from "../../api/_lib/daily-missions";
import { mostImproved, weekBefore } from "../../api/_lib/most-improved";
import { autoClassGoal } from "../src/ts/classroom/class-goals";
import {
  liveMissionStreak,
  missionBonusFor,
} from "../src/ts/lessons/daily-missions";

describe("today's missions", () => {
  it("the streak grows day by day and restarts after a gap", () => {
    expect(nextMissionStreak(undefined, "2026-12-10", "2026-12-09")).toEqual({
      days: 1,
      last: "2026-12-10",
    });
    const s = { days: 4, last: "2026-12-09" };
    expect(nextMissionStreak(s, "2026-12-10", "2026-12-09").days).toBe(5);
    expect(nextMissionStreak(s, "2026-12-12", "2026-12-11").days).toBe(1);
    // already done today: unchanged
    const today = { days: 5, last: "2026-12-10" };
    expect(nextMissionStreak(today, "2026-12-10", "2026-12-09")).toBe(today);
  });

  it("client and server agree on the bonus (extra on every 7th day)", () => {
    for (const d of [1, 2, 6, 7, 8, 14]) {
      expect(missionBonusFor(d)).toBe(serverBonus(d));
    }
    expect(missionBonusFor(7)).toBeGreaterThan(missionBonusFor(6));
    expect(MISSION_CATEGORIES).toEqual([
      "recommendation",
      "dailyChallenge",
      "adaptive",
    ]);
  });

  it("a streak only shows while it's still alive", () => {
    const s = { days: 3, last: "2026-12-08" };
    expect(liveMissionStreak(s, "2026-12-09", "2026-12-08")).toBe(3);
    expect(liveMissionStreak(s, "2026-12-10", "2026-12-09")).toBe(0);
  });
});

describe("class team goal", () => {
  it("every class gets a weekly challenge sized to the class", () => {
    expect(autoClassGoal(20)).toEqual({
      kind: "weekMinutes",
      stars: 600,
      reward: "",
    });
    expect(autoClassGoal(0).stars).toBe(30);
  });

  it("most improved: more typing than the same days last week", () => {
    const dates = ["2026-12-07", "2026-12-08"];
    expect(weekBefore("2026-12-07")).toBe("2026-11-30");
    const day = (min: number) => ({ t: min * 60 });
    const list = mostImproved(
      [
        {
          name: "Ann Lee",
          activityDays: { "2026-12-07": day(20), "2026-11-30": day(5) },
        },
        {
          name: "Ben",
          activityDays: { "2026-12-08": day(10), "2026-12-01": day(8) },
        },
        { name: "Cy", activityDays: { "2026-12-07": day(12) } },
        { name: "Di", activityDays: { "2026-12-07": day(3) } },
        {
          name: "Ed",
          activityDays: { "2026-12-07": day(30), "2026-11-30": day(30) },
        },
      ],
      dates,
    );
    // Ben only +2 (under 3), Di under 5 min this week, Ed no gain
    expect(list).toEqual([
      { name: "Ann", gainMin: 15 },
      { name: "Cy", gainMin: 12 },
    ]);
  });
});
