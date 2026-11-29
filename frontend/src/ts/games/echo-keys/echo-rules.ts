import type { DifficultyOption } from "../components/DifficultySegmented";

export type EchoDifficulty = DifficultyOption & {
  keys: string[];
  /** How long each key lights up while Tappy shows the pattern. */
  showMs: number;
};

const HOME = [..."asdfghjkl"];
const TOP = [..."qwertyuiop"];
const BOTTOM = [..."zxcvbnm"];

export const ECHO_DIFFICULTIES: EchoDifficulty[] = [
  { label: "Easy", hint: "home row", keys: HOME, showMs: 750 },
  {
    label: "Medium",
    hint: "home + top row",
    keys: [...HOME, ...TOP],
    showMs: 600,
  },
  {
    label: "Hard",
    hint: "all letters",
    keys: [...HOME, ...TOP, ...BOTTOM],
    showMs: 450,
  },
];

export const START_LENGTH = 3;
export const ECHO_LIVES = 3;

export type Rng = () => number;

/** Random keys, never the same key twice in a row (hard to see). */
export function makeSequence(
  keys: string[],
  length: number,
  rng: Rng,
): string[] {
  const out: string[] = [];
  for (let i = 0; i < length; i++) {
    let k = keys[Math.floor(rng() * keys.length) % keys.length] as string;
    if (keys.length > 1 && k === out[i - 1]) {
      k = keys[(keys.indexOf(k) + 1) % keys.length] as string;
    }
    out.push(k);
  }
  return out;
}

export type EchoState = {
  length: number;
  lives: number;
  score: number;
  rounds: number;
  longest: number;
  /** clean rounds in a row (a mistake resets it) */
  streak: number;
  bestStreak: number;
};

export const initialEcho = (): EchoState => ({
  length: START_LENGTH,
  lives: ECHO_LIVES,
  score: 0,
  rounds: 0,
  longest: 0,
  streak: 0,
  bestStreak: 0,
});

/** Bonus points for a clean round: +5 per round in a row after the first, up to +20. */
export const echoStreakBonus = (streak: number): number =>
  Math.min(Math.max(streak - 1, 0), 4) * 5;

/** Repeated the whole pattern: score it and make the next one longer. */
export function echoOnRoundWin(s: EchoState): EchoState {
  const streak = s.streak + 1;
  return {
    ...s,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    score: s.score + s.length * 10 + echoStreakBonus(streak),
    rounds: s.rounds + 1,
    longest: Math.max(s.longest, s.length),
    length: s.length + 1,
  };
}

/** Wrong key: lose a life and try a new pattern of the same length. */
export function echoOnMistake(s: EchoState): EchoState {
  return { ...s, lives: s.lives - 1, streak: 0 };
}

export const echoIsOver = (s: EchoState): boolean => s.lives <= 0;

/** 1-3 stars from the longest pattern repeated. */
export const echoStars = (longest: number): number =>
  longest >= 8 ? 3 : longest >= 5 ? 2 : longest > 0 ? 1 : 0;

export type EchoLevel = {
  /** 1-based */
  n: number;
  name: string;
  keys: string[];
  /** pattern lengths for 1, 2 and 3 stars (3 stars ends the level) */
  lengths: [number, number, number];
  /** lesson group needed before this level opens */
  requires?: "home-row" | "top-row" | "bottom-row";
};

const lvl = (
  n: number,
  name: string,
  keys: string,
  lengths: [number, number, number],
  requires?: EchoLevel["requires"],
): EchoLevel => ({ n, name, keys: [...keys], lengths, requires });

/** Finger levels, in the order of the typing lessons (letters only). */
export const ECHO_LEVELS: EchoLevel[] = [
  lvl(1, "Pointer Fingers", "fjgh", [4, 5, 6]),
  lvl(2, "Middle Fingers", "dkfj", [4, 6, 7]),
  lvl(3, "Ring Fingers", "sldk", [5, 6, 8]),
  lvl(4, "Pinky Fingers", "askl", [5, 7, 8]),
  lvl(5, "Home Row", "asdfghjkl", [5, 7, 9]),
  lvl(6, "Top Pointers", "rtyuei", [5, 7, 9], "home-row"),
  lvl(7, "Top Ring + Pinky", "qwop", [5, 7, 9], "home-row"),
  lvl(8, "Top Row", "qwertyuiop", [6, 8, 10], "home-row"),
  lvl(9, "Bottom Row", "zxcvbnm", [6, 8, 10], "top-row"),
  lvl(
    10,
    "All Letters",
    "abcdefghijklmnopqrstuvwxyz",
    [6, 9, 12],
    "bottom-row",
  ),
];

/** 0-3 stars for a level from the longest pattern repeated. */
export function levelStars(level: EchoLevel, longest: number): number {
  return level.lengths.filter((l) => longest >= l).length;
}

/** Level opened by lessons (the star chain is checked by the picker). */
export const levelUnlocked = (
  level: EchoLevel,
  groupDone: (groupId: string) => boolean,
): boolean => level.requires === undefined || groupDone(level.requires);
