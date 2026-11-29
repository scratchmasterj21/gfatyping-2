import { describe, expect, it } from "vitest";

import {
  bladeColors,
  bombChanceFor,
  BOOK_SIZE,
  COMBO_WINDOW_MS,
  comboBonus,
  dailyDifficultyIndex,
  FRUIT_BOOK,
  frenzyWords,
  FruitMatcher,
  GOLDEN_BONUS,
  GOLDEN_IDX,
  newBookFinds,
  nextCombo,
  pickFruitKind,
  sliceScore,
  startsFrenzy,
} from "../../src/ts/games/fruit-ninja/fruit-rules";

const typeAll = (
  m: FruitMatcher,
  s: string,
): ReturnType<FruitMatcher["handleKey"]>[] => [...s].map((c) => m.handleKey(c));

describe("fruit book", () => {
  it("has 12 kinds, the 5 originals first, golden last and rarest", () => {
    expect(BOOK_SIZE).toBe(12);
    expect(FRUIT_BOOK.slice(0, 5).map((k) => k.key)).toEqual([
      "banana",
      "apple",
      "watermelon",
      "orange",
      "grape",
    ]);
    expect(FRUIT_BOOK[GOLDEN_IDX]?.rarity).toBe("legendary");
    const golden = FRUIT_BOOK[GOLDEN_IDX]?.weight ?? 0;
    expect(
      FRUIT_BOOK.every((k, i) => i === GOLDEN_IDX || k.weight > golden),
    ).toBe(true);
  });

  it("picks kinds by weight", () => {
    expect(pickFruitKind(() => 0)).toBe(0);
    expect(pickFruitKind(() => 0.999999)).toBe(GOLDEN_IDX);
    let seed = 1;
    const rng = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const counts = new Array<number>(BOOK_SIZE).fill(0);
    for (let i = 0; i < 20000; i++) counts[pickFruitKind(rng)]++;
    expect(counts[0]).toBeGreaterThan(counts[GOLDEN_IDX] as number);
    expect(counts[GOLDEN_IDX]).toBeGreaterThan(0);
  });

  it("lists only new finds, 1-based and sorted", () => {
    const found = (n: number): boolean => n === 2;
    expect(newBookFinds([5, 1, 0, 1, 99, -1], found)).toEqual([1, 6]);
    expect(newBookFinds([], found)).toEqual([]);
  });
});

describe("combos + frenzy", () => {
  it("builds combos only when slicing quickly", () => {
    expect(nextCombo(0, null, 1000)).toBe(1);
    expect(nextCombo(1, 1000, 1000 + COMBO_WINDOW_MS)).toBe(2);
    expect(nextCombo(4, 1000, 1001 + COMBO_WINDOW_MS)).toBe(1);
  });

  it("gives a capped combo bonus", () => {
    expect(comboBonus(1)).toBe(0);
    expect(comboBonus(3)).toBe(10);
    expect(comboBonus(100)).toBe(comboBonus(11));
  });

  it("starts a frenzy every 5 combo", () => {
    expect(startsFrenzy(5)).toBe(true);
    expect(startsFrenzy(10)).toBe(true);
    expect(startsFrenzy(4)).toBe(false);
    expect(startsFrenzy(0)).toBe(false);
  });

  it("scores slices with frenzy double and golden bonus", () => {
    const base = {
      word: "kiwi",
      streak: 1,
      combo: 1,
      frenzy: false,
      golden: false,
    };
    expect(sliceScore(base)).toBe(10 + 8 + 1);
    expect(sliceScore({ ...base, frenzy: true })).toBe(38);
    expect(sliceScore({ ...base, golden: true })).toBe(19 + GOLDEN_BONUS);
    expect(sliceScore({ ...base, combo: 3 })).toBe(29);
  });

  it("frenzy words are short words from the player's own list", () => {
    expect(frenzyWords(["cat", "dog", "fish", "sun", "elephant"])).toEqual([
      "cat",
      "dog",
      "fish",
      "sun",
    ]);
    const long = ["banana", "elephant", "computer"];
    expect(frenzyWords(long)).toEqual(["banana", "elephant", "computer"]);
  });
});

describe("bombs", () => {
  it("no bombs in wave 1, capped at 50%", () => {
    expect(bombChanceFor(1, 0.1)).toBe(0);
    expect(bombChanceFor(3, 0.1)).toBeCloseTo(0.2);
    expect(bombChanceFor(50, 0.1)).toBe(0.5);
  });

  it("slices a fruit word", () => {
    const m = new FruitMatcher();
    m.register("kiwi");
    expect(typeAll(m, "kiwi").at(-1)).toEqual({
      status: "slice",
      word: "kiwi",
    });
  });

  it("explodes a bomb only when its whole word is typed", () => {
    const m = new FruitMatcher();
    m.register("boom", true);
    const r = typeAll(m, "boo");
    expect(r.every((x) => x.status === "typing")).toBe(true);
    expect(m.handleKey("m")).toEqual({ status: "bomb", word: "boom" });
  });

  it("a fruit that starts with a bomb word doesn't set off the bomb", () => {
    const m = new FruitMatcher();
    m.register("cat", true);
    m.register("cats");
    expect(typeAll(m, "cat").at(-1)?.status).toBe("typing");
    expect(m.handleKey("s")).toEqual({ status: "slice", word: "cats" });
    // the bomb is still there and safe
    expect(m.matches()).toEqual([]);
  });

  it("a fruit that prefixes a bomb word wins", () => {
    const m = new FruitMatcher();
    m.register("cats", true);
    m.register("cat");
    expect(typeAll(m, "cat").at(-1)).toEqual({ status: "slice", word: "cat" });
  });

  it("backing off a bomb prefix is safe", () => {
    const m = new FruitMatcher();
    m.register("bomb", true);
    m.register("bat");
    typeAll(m, "bo");
    m.handleKey("Backspace");
    expect(typeAll(m, "at").at(-1)).toEqual({ status: "slice", word: "bat" });
  });

  it("wrong keys miss and clear after 3", () => {
    const m = new FruitMatcher();
    m.register("pear");
    m.handleKey("p");
    expect(m.handleKey("x")).toEqual({ status: "miss" });
    m.handleKey("x");
    m.handleKey("x");
    expect(m.getBuffer()).toBe("");
  });

  it("clears typed letters when the target falls away", () => {
    const m = new FruitMatcher();
    m.register("plum");
    typeAll(m, "pl");
    m.unregister("plum");
    expect(m.getBuffer()).toBe("");
  });

  it("is case-insensitive", () => {
    const m = new FruitMatcher();
    m.register("Fig");
    expect(typeAll(m, "fig").at(-1)).toEqual({ status: "slice", word: "Fig" });
  });
});

describe("blades + daily", () => {
  it("blade colours fall back to classic", () => {
    expect(bladeColors("fire")).toContain("orange");
    expect(bladeColors("nope")).toEqual(bladeColors("classic"));
    expect(bladeColors(undefined)).toEqual(bladeColors("classic"));
  });

  it("daily speed is Medium or faster, never easier than the level", () => {
    const labels = ["Easy", "Medium", "Hard"];
    expect(dailyDifficultyIndex(labels, () => false)).toBe(1);
    expect(dailyDifficultyIndex(labels, (l) => l !== "Hard")).toBe(2);
    expect(dailyDifficultyIndex(labels, () => true)).toBe(2);
  });
});
