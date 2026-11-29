import { describe, expect, it } from "vitest";

import {
  ECHO_LEVELS,
  echoOnMistake,
  echoOnRoundWin,
  echoStreakBonus,
  initialEcho,
  levelStars,
  levelUnlocked,
} from "../../src/ts/games/echo-keys/echo-rules";

describe("echo keys finger levels", () => {
  it("has 10 letter-only levels with rising star lengths", () => {
    expect(ECHO_LEVELS).toHaveLength(10);
    ECHO_LEVELS.forEach((l, i) => {
      expect(l.n).toBe(i + 1);
      expect(l.keys.length).toBeGreaterThanOrEqual(3);
      for (const k of l.keys) expect(k).toMatch(/^[a-z]$/);
      const [a, b, c] = l.lengths;
      expect(a).toBeLessThan(b);
      expect(b).toBeLessThan(c);
    });
    expect(ECHO_LEVELS[9]?.keys).toHaveLength(26);
  });

  it("gives stars by pattern length", () => {
    const l = ECHO_LEVELS[0]!;
    expect([0, 3, 4, 5, 6, 9].map((n) => levelStars(l, n))).toEqual([
      0, 0, 1, 2, 3, 3,
    ]);
  });

  it("locks rows until their lessons are done", () => {
    const done = new Set(["home-row"]);
    const open = ECHO_LEVELS.filter((l) =>
      levelUnlocked(l, (g) => done.has(g)),
    ).map((l) => l.n);
    expect(open).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(
      ECHO_LEVELS.filter((l) => levelUnlocked(l, () => false)).map((l) => l.n),
    ).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("echo keys streak", () => {
  it("bonus grows from the 2nd clean round, capped at +20", () => {
    expect([0, 1, 2, 3, 5, 9].map(echoStreakBonus)).toEqual([
      0, 0, 5, 10, 20, 20,
    ]);
  });

  it("counts clean rounds and resets on a mistake", () => {
    let s = echoOnRoundWin(initialEcho()); // 3 keys: 30
    s = echoOnRoundWin(s); // 4 keys: 40 + 5
    expect(s).toMatchObject({ streak: 2, bestStreak: 2, score: 75 });
    s = echoOnMistake(s);
    expect(s).toMatchObject({ streak: 0, bestStreak: 2 });
    s = echoOnRoundWin(s); // 5 keys, no bonus
    expect(s).toMatchObject({ streak: 1, score: 125 });
  });
});
