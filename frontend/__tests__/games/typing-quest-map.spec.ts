import { describe, expect, it } from "vitest";

import {
  ARCADE_REQUIRES,
  ARCADE_STAGES as SERVER_STAGES,
  arcadeMax,
  arcadePayout,
} from "../../../api/_lib/arcade";
import { ARCADE_STAGES } from "../../src/ts/games/shared/arcade-store";
import {
  canUse,
  heroMove,
  monsterMove,
  newBattle,
  SPELL_WORDS,
  wordsForMove,
} from "../../src/ts/games/typing-rpg/battle-engine";
import {
  AREAS,
  areaDifficultyWave,
  areaMonsterCount,
  areaOpen,
  areaStars,
  BOOK,
  bookIdFor,
  COINS_PER_AREA_STAR,
} from "../../src/ts/games/typing-rpg/quest-map";
import type { MonsterKind } from "../../src/ts/games/typing-rpg/wave-appearance";

const never = (): number => 0.99;

const fight = (
  kind: MonsterKind,
  opts: {
    spells?: ("fire" | "ice" | "zap")[];
    floor?: number;
    boss?: boolean;
  } = {},
) =>
  newBattle({
    hero: {
      hp: 100,
      maxHp: 100,
      level: 1,
      potions: 2,
      spells: opts.spells ?? [],
    },
    monster: {
      name: "Test",
      kind,
      hp: 60,
      maxHp: 60,
      attack: 4,
      floorIndex: opts.floor ?? 0,
      boss: opts.boss === true,
    },
  });

const clean = { wordsDone: 3, mistakes: 0, timeUsed: 0.9 };

describe("typing quest map", () => {
  it("areas: 2 waves then the boss, harder each area, lesson gates", () => {
    expect(AREAS).toHaveLength(4);
    expect([1, 2, 3].map(areaMonsterCount)).toEqual([3, 4, 1]);
    expect(areaDifficultyWave(3, 1)).toBeGreaterThan(areaDifficultyWave(0, 2));
    const none = (): boolean => false;
    expect(AREAS.map((a) => areaOpen(a, none))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    // the server checks the same groups
    for (const a of AREAS.slice(1)) {
      expect(ARCADE_REQUIRES[`qmap-${a.index + 1}`]).toBe(a.requires);
    }
  });

  it("area stars: boss, half HP, no heals", () => {
    const base = { cleared: true, hp: 80, maxHp: 100, healsUsed: 0 };
    expect(areaStars({ ...base, cleared: false })).toBe(0);
    expect(areaStars(base)).toBe(3);
    expect(areaStars({ ...base, healsUsed: 1 })).toBe(2);
    expect(areaStars({ ...base, hp: 20, healsUsed: 1 })).toBe(1);
  });

  it("the book has every monster once, and Deep monsters count", () => {
    expect(BOOK).toHaveLength(20);
    expect(new Set(BOOK.map((b) => b.id)).size).toBe(20);
    expect(bookIdFor({ name: "Leaf Bat", kind: "bat", floorIndex: 0 })).toBe(4);
    expect(
      bookIdFor({ name: "Deep Leaf Bat", kind: "bat", floorIndex: 0 }),
    ).toBe(4);
    expect(
      bookIdFor({
        name: "Slime King",
        kind: "slime",
        floorIndex: 0,
        boss: true,
      }),
    ).toBe(17);
  });

  it("server and client agree on keys and coins", () => {
    expect(SERVER_STAGES["qmap"]).toBe(ARCADE_STAGES.qmap);
    expect(SERVER_STAGES["qbook"]).toBe(ARCADE_STAGES.qbook);
    expect(arcadeMax("qmap-4")).toBe(3);
    expect(arcadeMax("qmap-5")).toBe(0);
    expect(arcadeMax("qbook-20")).toBe(1);
    expect(arcadePayout("qmap-1", 1, 3)).toBe(2 * COINS_PER_AREA_STAR);
    expect(arcadePayout("qbook-3", 0, 1)).toBe(2);
    expect(arcadePayout("snack-1", 0, 2)).toBe(4);
  });
});

describe("typing quest spells and new monsters", () => {
  it("spells need lessons, work once per battle, stronger on a weak floor", () => {
    expect(canUse(fight("slime"), "fire")).toBe(false);
    const s = fight("slime", { spells: ["fire", "ice"], floor: 0 });
    expect(canUse(s, "fire")).toBe(true);
    const weak = heroMove(s, { move: "fire", ...clean }, never);
    expect(weak.weak).toBe(true);
    expect(canUse(s, "fire")).toBe(false);
    const normal = heroMove(s, { move: "ice", ...clean }, never);
    expect(normal.weak).toBe(false);
    expect(weak.damage).toBe(Math.round(normal.damage * 1.5));
  });

  it("spell words use the right keys", () => {
    for (const w of SPELL_WORDS.fire) expect(w).toMatch(/^[asdfghjkl]+$/);
    for (const w of SPELL_WORDS.ice) expect(w).toMatch(/^[qwertyuiop]+$/);
    expect(wordsForMove("zap", ["cat"], Math.random)).toHaveLength(3);
  });

  it("golems want long words; mimics eat mistakes", () => {
    const pool = ["cat", "dog", "garden", "rabbit"];
    for (const w of wordsForMove("quick", pool, Math.random, "golem")) {
      expect(w.length).toBeGreaterThanOrEqual(6);
    }
    const m = fight("mimic");
    m.monster.hp = 50;
    const out = heroMove(
      m,
      { move: "quick", wordsDone: 0, mistakes: 4, timeUsed: 1 },
      never,
    );
    expect(out.ate).toBe(4);
    expect(m.monster.hp).toBe(54);
  });

  it("bosses charge a big attack that guard blocks", () => {
    const s = fight("slime", { boss: true });
    monsterMove(s, never);
    monsterMove(s, never);
    const charge = monsterMove(s, never);
    expect(charge.charged).toBe(true);
    expect(charge.damage).toBe(0);
    const big = monsterMove(s, never);
    expect(big.big).toBe(true);
    expect(big.damage).toBe(10);
    // again, but guarded
    monsterMove(s, never);
    monsterMove(s, never);
    s.hero.guarding = true;
    expect(monsterMove(s, never).damage).toBe(5);
  });
});
