import { describe, expect, it } from "vitest";

import {
  customerPatience,
  dayGoalText,
  dayProgress,
  dayStars,
  initialSnack,
  isBusyHour,
  makeVipOrder,
  rollVip,
  SNACK_DAYS,
  snackDay,
  snackOnLeave,
  snackOnServe,
  snackPerks,
  SnackState,
} from "../../src/ts/games/snack-shop/snack-rules";

const seq = (...values: number[]): (() => number) => {
  let i = 0;
  return () => values[i++ % values.length] as number;
};

const shift = (over: Partial<SnackState>): SnackState => ({
  ...initialSnack(),
  ...over,
});

describe("snack shop days", () => {
  it("has 10 days numbered 1..10 that get harder", () => {
    expect(SNACK_DAYS.map((d) => d.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const goal of ["served", "rush", "points"] as const) {
      const targets = SNACK_DAYS.filter((d) => d.goal === goal).map(
        (d) => d.target,
      );
      expect(targets).toEqual([...targets].sort((a, b) => a - b));
    }
    expect(SNACK_DAYS.at(-1)).toMatchObject({ busy: true, vip: true });
    expect(snackDay(null)).toBeUndefined();
    expect(snackDay(3)?.goal).toBe("rush");
  });

  it("describes goals and twists", () => {
    expect(dayGoalText(SNACK_DAYS[0]!)).toBe("Serve 6 customers");
    expect(dayGoalText(SNACK_DAYS[8]!)).toBe(
      "Serve 13 customers · Busy hour · VIPs",
    );
  });

  it("gives 1 star for the goal, more for beating it", () => {
    const d = SNACK_DAYS[0]!; // serve 6
    expect(dayStars(d, shift({ served: 5 }))).toBe(0);
    expect(dayStars(d, shift({ served: 6 }))).toBe(1);
    expect(dayStars(d, shift({ served: 8 }))).toBe(2);
    expect(dayStars(d, shift({ served: 10 }))).toBe(3);
    const rush = snackDay(3)!;
    expect(dayProgress(rush, shift({ bestCombo: 5, combo: 0 }))).toBe(5);
    const pts = snackDay(5)!;
    expect(dayStars(pts, shift({ score: 480 }))).toBe(3);
  });

  it("runs busy hour through the middle third on busy days only", () => {
    const busy = snackDay(4);
    expect(isBusyHour(busy, 10, 90)).toBe(false);
    expect(isBusyHour(busy, 30, 90)).toBe(true);
    expect(isBusyHour(busy, 59, 90)).toBe(true);
    expect(isBusyHour(busy, 60, 90)).toBe(false);
    expect(isBusyHour(snackDay(1), 45, 90)).toBe(false);
    expect(isBusyHour(undefined, 45, 90)).toBe(false);
  });

  it("rolls VIPs only on VIP days, never the first customer", () => {
    const vip = snackDay(5);
    expect(rollVip(vip, 0, () => 0)).toBe(false);
    expect(rollVip(vip, 3, () => 0.1)).toBe(true);
    expect(rollVip(vip, 3, () => 0.9)).toBe(false);
    expect(rollVip(snackDay(1), 3, () => 0)).toBe(false);
  });

  it("makes VIP orders one word longer from the same words", () => {
    expect(makeVipOrder(["cat", "dog", "sun"], 1, seq(0)).split(" ")).toEqual([
      "cat",
      "cat",
    ]);
    expect(
      makeVipOrder(["cat", "dog", "sun"], 3, seq(0)).split(" "),
    ).toHaveLength(4);
    expect(makeVipOrder([], 2, seq(0))).toBe("snack box");
  });
});

describe("snack shop perks", () => {
  it("maps owned keys to perks", () => {
    expect(snackPerks(["chairs", "neon"])).toMatchObject({
      chairs: true,
      neon: true,
      tipjar: false,
      bell: false,
    });
  });

  it("adds chair seconds, shortens busy hour, lengthens VIPs", () => {
    expect(customerPatience(10, {})).toBe(10);
    expect(customerPatience(10, { chairs: true })).toBe(12);
    expect(customerPatience(10, { busy: true })).toBe(7);
    expect(customerPatience(10, { vip: true })).toBe(15);
  });

  it("pays x3 for VIPs and +20% with the tip jar", () => {
    const s = initialSnack();
    expect(snackOnServe(s, "cat", 1).score).toBe(16);
    expect(snackOnServe(s, "cat", 1, { vip: true })).toMatchObject({
      score: 48,
      vipServed: 1,
    });
    expect(snackOnServe(s, "cat", 1, { tipjar: true }).score).toBe(19);
  });

  it("the bell brings back the first leaver only", () => {
    const s = shift({ combo: 2 });
    const first = snackOnLeave(s, true);
    expect(first.cameBack).toBe(true);
    expect(first.state).toMatchObject({ strikes: 0, combo: 2, bellUsed: true });
    const second = snackOnLeave(first.state, true);
    expect(second.cameBack).toBe(false);
    expect(second.state).toMatchObject({ strikes: 1, combo: 0 });
    expect(snackOnLeave(s, false).state.strikes).toBe(1);
  });
});
