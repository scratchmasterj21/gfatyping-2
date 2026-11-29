import type { PaletteName } from "../shared/game-palette";

/**
 * Pure Fruit Ninja rules: fruit book, combos + frenzy scoring, bomb-safe
 * word matching, blade colours and the Daily Slice difficulty.
 */

// ---------- fruit book ----------

export type FruitKind = {
  key: string;
  name: string;
  emoji: string;
  /** spawn weight (bigger = more common) */
  weight: number;
  rarity: "common" | "uncommon" | "rare" | "legendary";
};

/** Book order: entry n (1..12) is FRUIT_BOOK[n - 1]. */
export const FRUIT_BOOK: readonly FruitKind[] = [
  { key: "banana", name: "Banana", emoji: "🍌", weight: 10, rarity: "common" },
  { key: "apple", name: "Apple", emoji: "🍎", weight: 10, rarity: "common" },
  {
    key: "watermelon",
    name: "Watermelon",
    emoji: "🍉",
    weight: 10,
    rarity: "common",
  },
  { key: "orange", name: "Orange", emoji: "🍊", weight: 10, rarity: "common" },
  { key: "grape", name: "Grapes", emoji: "🍇", weight: 10, rarity: "common" },
  { key: "cherry", name: "Cherry", emoji: "🍒", weight: 5, rarity: "uncommon" },
  { key: "peach", name: "Peach", emoji: "🍑", weight: 5, rarity: "uncommon" },
  { key: "kiwi", name: "Kiwi", emoji: "🥝", weight: 4, rarity: "uncommon" },
  {
    key: "pineapple",
    name: "Pineapple",
    emoji: "🍍",
    weight: 3,
    rarity: "uncommon",
  },
  { key: "coconut", name: "Coconut", emoji: "🥥", weight: 2, rarity: "rare" },
  {
    key: "dragonfruit",
    name: "Dragon Fruit",
    emoji: "🐉",
    weight: 1.5,
    rarity: "rare",
  },
  {
    key: "golden",
    name: "Golden Apple",
    emoji: "✨",
    weight: 0.35,
    rarity: "legendary",
  },
];

export const BOOK_SIZE = FRUIT_BOOK.length;
export const GOLDEN_IDX = BOOK_SIZE - 1;
/** Extra points for slicing the golden fruit. */
export const GOLDEN_BONUS = 50;

/** Weighted random fruit kind index (0-based). */
export function pickFruitKind(rng: () => number = Math.random): number {
  const total = FRUIT_BOOK.reduce((s, k) => s + k.weight, 0);
  let r = rng() * total;
  for (let i = 0; i < FRUIT_BOOK.length; i++) {
    r -= (FRUIT_BOOK[i] as FruitKind).weight;
    if (r < 0) return i;
  }
  return 0;
}

/**
 * Book numbers (1-based, sorted) for kinds sliced this run that aren't in
 * the book yet.
 */
export function newBookFinds(
  slicedIdx: Iterable<number>,
  found: (n: number) => boolean,
): number[] {
  const out = new Set<number>();
  for (const i of slicedIdx) {
    if (!Number.isInteger(i) || i < 0 || i >= BOOK_SIZE) continue;
    if (!found(i + 1)) out.add(i + 1);
  }
  return [...out].sort((a, b) => a - b);
}

// ---------- combos + frenzy ----------

/** Next slice within this time keeps the combo going. */
export const COMBO_WINDOW_MS = 2500;
/** Every this many combo slices starts a Fruit Frenzy. */
export const FRENZY_EVERY = 5;
export const FRENZY_MS = 5000;
/** Time between frenzy fruits. */
export const FRENZY_SPAWN_MS = 420;
const COMBO_BONUS_STEP = 5;
const COMBO_BONUS_CAP = 10;

/** Combo after a slice at `now` (1 = a fresh start). */
export function nextCombo(
  combo: number,
  lastSliceAt: number | null,
  now: number,
): number {
  if (lastSliceAt === null || combo <= 0) return 1;
  return now - lastSliceAt <= COMBO_WINDOW_MS ? combo + 1 : 1;
}

export const comboBonus = (combo: number): number =>
  combo < 2 ? 0 : Math.min(combo - 1, COMBO_BONUS_CAP) * COMBO_BONUS_STEP;

/** True when this combo count should start a frenzy. */
export const startsFrenzy = (combo: number): boolean =>
  combo > 0 && combo % FRENZY_EVERY === 0;

export function sliceScore(p: {
  word: string;
  streak: number;
  combo: number;
  frenzy: boolean;
  golden: boolean;
}): number {
  const base = 10 + p.word.length * 2 + p.streak + comboBonus(p.combo);
  return base * (p.frenzy ? 2 : 1) + (p.golden ? GOLDEN_BONUS : 0);
}

/**
 * Frenzy words: the short ones from the player's own list (so never easier
 * than their level). Falls back to the shortest 8.
 */
export function frenzyWords(words: readonly string[], maxLen = 5): string[] {
  const uniq = [...new Set(words.filter((w) => w.length > 0))];
  const short = uniq.filter((w) => w.length <= maxLen);
  if (short.length >= 4) return short;
  return uniq.sort((a, b) => a.length - b.length).slice(0, 8);
}

// ---------- bombs ----------

/** Bomb chance for a wave: none in wave 1, then grows, capped at 50%. */
export function bombChanceFor(wave: number, base: number): number {
  if (wave <= 1) return 0;
  return Math.min(0.5, base * (wave - 1));
}

export type FruitMatch =
  | { status: "none" }
  | { status: "typing"; matches: string[] }
  | { status: "slice"; word: string }
  | { status: "bomb"; word: string }
  | { status: "miss" };

/** Wrong keys in a row before the typed letters are cleared. */
const MISS_STREAK_LIMIT = 3;

/**
 * Word matcher that knows about bombs. A bomb only goes off when its whole
 * word is typed and no fruit word could still be meant (typing "cat" for a
 * "cats" fruit never sets off a "cat" bomb). Fruit wins any exact tie.
 */
export class FruitMatcher {
  private buffer = "";
  /** word -> is a bomb */
  private words = new Map<string, boolean>();
  private missStreak = 0;
  private readonly onChange: (buf: string, matches: string[]) => void;

  constructor(
    onChange: (buf: string, matches: string[]) => void = () => undefined,
  ) {
    this.onChange = onChange;
  }

  register(word: string, bomb = false): void {
    this.words.set(word, bomb);
  }

  unregister(word: string): void {
    this.words.delete(word);
    if (this.buffer !== "" && this.matchesFor(this.buffer).length === 0) {
      this.reset();
    } else {
      this.emit();
    }
  }

  clear(): void {
    this.words.clear();
    this.reset();
  }

  getBuffer(): string {
    return this.buffer;
  }

  /** Active words starting with the typed letters ("" = none typed). */
  matches(): string[] {
    return this.buffer === "" ? [] : this.matchesFor(this.buffer);
  }

  handleKey(char: string): FruitMatch {
    if (char === "Backspace") {
      this.buffer = this.buffer.slice(0, -1);
      this.missStreak = 0;
      this.emit();
      return { status: "none" };
    }
    const next = this.buffer + char;
    const nextLower = next.toLowerCase();
    const cands = this.matchesFor(next);
    if (cands.length === 0) {
      this.missStreak++;
      if (this.missStreak >= MISS_STREAK_LIMIT) {
        this.reset();
      } else {
        this.emit();
      }
      return { status: "miss" };
    }
    this.missStreak = 0;
    this.buffer = next;

    const exact = cands.filter((w) => w.toLowerCase() === nextLower);
    const fruit = exact.find((w) => this.words.get(w) === false);
    if (fruit !== undefined) {
      this.words.delete(fruit);
      this.reset();
      return { status: "slice", word: fruit };
    }
    const bomb = exact[0];
    const fruitStillMeant = cands.some((w) => this.words.get(w) === false);
    if (bomb !== undefined && !fruitStillMeant) {
      this.words.delete(bomb);
      this.reset();
      return { status: "bomb", word: bomb };
    }
    this.emit();
    return { status: "typing", matches: cands };
  }

  private matchesFor(typed: string): string[] {
    const t = typed.toLowerCase();
    return [...this.words.keys()].filter((w) => w.toLowerCase().startsWith(t));
  }

  private reset(): void {
    this.buffer = "";
    this.missStreak = 0;
    this.emit();
  }

  private emit(): void {
    this.onChange(this.buffer, this.matches());
  }
}

// ---------- blades ----------

/** Slice trail colours per blade look ("classic" = free). */
export const BLADE_COLORS: Record<string, PaletteName[]> = {
  classic: ["cloud", "cream"],
  fire: ["red", "orange", "yellow"],
  ice: ["sky", "blue", "cloud"],
  rainbow: ["red", "orange", "yellow", "green", "blue", "purple"],
};

export const bladeColors = (look: string | undefined): PaletteName[] =>
  BLADE_COLORS[look ?? "classic"] ?? (BLADE_COLORS["classic"] as PaletteName[]);

// ---------- daily slice ----------

export const DAILY_SLICE_WAVES = 6;
export const DAILY_SLICE_MAX_SCORE = 20000;

/**
 * Daily Slice speed: Medium, or the first faster one the player is allowed
 * (never easier than their level). `labels` are slowest first.
 */
export function dailyDifficultyIndex(
  labels: readonly string[],
  locked: (label: string) => boolean,
): number {
  for (let i = 1; i < labels.length; i++) {
    if (!locked(labels[i] as string)) return i;
  }
  return Math.max(0, labels.length - 1);
}
