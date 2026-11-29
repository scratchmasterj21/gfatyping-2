import type { DifficultyOption } from "../components/DifficultySegmented";

export type SnackDifficulty = DifficultyOption & {
  /** Seconds each customer waits. */
  patience: number;
  /** Longest order, in words. */
  maxWords: number;
  /** Length of the shift. */
  seconds: number;
};

export const SNACK_DIFFICULTIES: SnackDifficulty[] = [
  {
    label: "Easy",
    hint: "1-word orders",
    patience: 14,
    maxWords: 1,
    seconds: 90,
  },
  {
    label: "Medium",
    hint: "up to 2 words",
    patience: 12,
    maxWords: 2,
    seconds: 90,
  },
  {
    label: "Hard",
    hint: "up to 3 words",
    patience: 10,
    maxWords: 3,
    seconds: 90,
  },
];

export const MAX_STRIKES = 3;
/** Serving this many in a row starts rush hour (double points). */
export const RUSH_AFTER = 3;

export type Rng = () => number;

const pick = <T>(arr: readonly T[], rng: Rng): T =>
  arr[Math.floor(rng() * arr.length) % arr.length] as T;

/** An order is 1..maxWords words from the list (short words for longer orders). */
export function makeOrder(words: string[], maxWords: number, rng: Rng): string {
  const pool = words.filter((w) => w.length > 0 && !w.includes(" "));
  if (pool.length === 0) return "snack";
  const count = 1 + Math.floor(rng() * Math.max(1, maxWords));
  const shortPool = pool.filter((w) => w.length <= 6);
  const source = count > 1 && shortPool.length >= 3 ? shortPool : pool;
  return Array.from({ length: count }, () => pick(source, rng)).join(" ");
}

export type SnackState = {
  score: number;
  served: number;
  strikes: number;
  combo: number;
  bestCombo: number;
  /** service bell already rang this shift */
  bellUsed: boolean;
  vipServed: number;
};

export const initialSnack = (): SnackState => ({
  score: 0,
  served: 0,
  strikes: 0,
  combo: 0,
  bestCombo: 0,
  bellUsed: false,
  vipServed: 0,
});

export const isRushHour = (s: SnackState): boolean => s.combo >= RUSH_AFTER;

export type ServeOptions = { vip?: boolean; tipjar?: boolean };

/**
 * Points: 2 per letter plus up to 10 for speed, doubled in rush hour,
 * x3 for a VIP, +20% with the tip jar.
 */
export function snackOnServe(
  s: SnackState,
  order: string,
  patienceLeft: number,
  opts: ServeOptions = {},
): SnackState {
  const base =
    order.length * 2 + Math.round(Math.min(1, Math.max(0, patienceLeft)) * 10);
  const mult =
    (isRushHour(s) ? 2 : 1) *
    (opts.vip === true ? VIP_POINTS : 1) *
    (opts.tipjar === true ? TIP_BONUS : 1);
  const combo = s.combo + 1;
  return {
    ...s,
    score: s.score + Math.round(base * mult),
    served: s.served + 1,
    vipServed: s.vipServed + (opts.vip === true ? 1 : 0),
    combo,
    bestCombo: Math.max(s.bestCombo, combo),
  };
}

/** A customer gave up waiting. */
export function snackOnMiss(s: SnackState): SnackState {
  return { ...s, strikes: s.strikes + 1, combo: 0 };
}

/**
 * A customer is leaving. With the service bell, the first one each shift
 * comes back instead (no strike, combo kept).
 */
export function snackOnLeave(
  s: SnackState,
  bell: boolean,
): { state: SnackState; cameBack: boolean } {
  if (bell && !s.bellUsed) {
    return { state: { ...s, bellUsed: true }, cameBack: true };
  }
  return { state: snackOnMiss(s), cameBack: false };
}

// ---- shop upgrades ----

export const CHAIRS_SECONDS = 2;
export const TIP_BONUS = 1.2;
export const VIP_POINTS = 3;
/** VIPs wait this much longer (their patience drains slower). */
export const VIP_PATIENCE = 1.5;
/** Patience during busy hour. */
export const BUSY_PATIENCE = 0.7;

export type SnackPerks = {
  chairs: boolean;
  tipjar: boolean;
  bell: boolean;
  plant: boolean;
  fishbowl: boolean;
  jukebox: boolean;
  neon: boolean;
};

/** Owned upgrade / decor keys -> perk flags. */
export const snackPerks = (keys: readonly string[]): SnackPerks => ({
  chairs: keys.includes("chairs"),
  tipjar: keys.includes("tipjar"),
  bell: keys.includes("bell"),
  plant: keys.includes("plant"),
  fishbowl: keys.includes("fishbowl"),
  jukebox: keys.includes("jukebox"),
  neon: keys.includes("neon"),
});

/** Seconds a customer waits (base = the level's patience). */
export function customerPatience(
  base: number,
  opts: { chairs?: boolean; busy?: boolean; vip?: boolean },
): number {
  let sec = base + (opts.chairs === true ? CHAIRS_SECONDS : 0);
  if (opts.busy === true) sec *= BUSY_PATIENCE;
  if (opts.vip === true) sec *= VIP_PATIENCE;
  return Math.round(sec * 10) / 10;
}

// ---- shop days (stages) ----

export type SnackGoal = "served" | "rush" | "points";

export type SnackDay = {
  /** 1-based */
  n: number;
  name: string;
  goal: SnackGoal;
  target: number;
  busy?: boolean;
  vip?: boolean;
};

export const SNACK_DAYS: SnackDay[] = [
  { n: 1, name: "Opening Day", goal: "served", target: 6 },
  { n: 2, name: "Regulars", goal: "served", target: 8 },
  { n: 3, name: "Combo Time", goal: "rush", target: 5 },
  { n: 4, name: "Busy Lunch", goal: "served", target: 9, busy: true },
  { n: 5, name: "VIP Visit", goal: "points", target: 300, vip: true },
  { n: 6, name: "Rush Master", goal: "rush", target: 8 },
  { n: 7, name: "Lunch Rush", goal: "served", target: 12, busy: true },
  { n: 8, name: "Fancy Guests", goal: "points", target: 500, vip: true },
  {
    n: 9,
    name: "Big Crowd",
    goal: "served",
    target: 13,
    busy: true,
    vip: true,
  },
  {
    n: 10,
    name: "Snack Festival",
    goal: "points",
    target: 700,
    busy: true,
    vip: true,
  },
];

export const snackDay = (n: number | null | undefined): SnackDay | undefined =>
  n === null || n === undefined ? undefined : SNACK_DAYS.find((d) => d.n === n);

const GOAL_WORD: Record<SnackGoal, string> = {
  served: "Serve",
  rush: "Streak of",
  points: "Earn",
};
const GOAL_UNIT: Record<SnackGoal, string> = {
  served: "customers",
  rush: "in a row",
  points: "points",
};

/** e.g. "Serve 8 customers · Busy hour · VIPs" */
export function dayGoalText(d: SnackDay): string {
  const extras = [d.busy === true && "Busy hour", d.vip === true && "VIPs"]
    .filter((x): x is string => typeof x === "string")
    .map((x) => ` · ${x}`)
    .join("");
  return `${GOAL_WORD[d.goal]} ${d.target} ${GOAL_UNIT[d.goal]}${extras}`;
}

/** How far the shift got toward the day's goal. */
export const dayProgress = (d: SnackDay, s: SnackState): number =>
  d.goal === "served" ? s.served : d.goal === "rush" ? s.bestCombo : s.score;

/** 1 star = goal met, 2 = 30% over, 3 = 60% over. */
export function dayStars(d: SnackDay, s: SnackState): number {
  const v = dayProgress(d, s);
  if (v >= Math.ceil(d.target * 1.6)) return 3;
  if (v >= Math.ceil(d.target * 1.3)) return 2;
  return v >= d.target ? 1 : 0;
}

/** Busy hour runs through the middle third of the shift. */
export const isBusyHour = (
  d: SnackDay | undefined,
  elapsedSec: number,
  shiftSec: number,
): boolean =>
  d?.busy === true &&
  elapsedSec >= shiftSec / 3 &&
  elapsedSec < (shiftSec * 2) / 3;

/** About 1 in 4 customers is a VIP on VIP days (never the first). */
export const rollVip = (
  d: SnackDay | undefined,
  index: number,
  rng: Rng,
): boolean => d?.vip === true && index > 0 && rng() < 0.25;

/** VIP order: one word longer than the level's longest order (min 2). */
export function makeVipOrder(
  words: string[],
  maxWords: number,
  rng: Rng,
): string {
  const pool = words.filter((w) => w.length > 0 && !w.includes(" "));
  if (pool.length === 0) return "snack box";
  const count = Math.max(2, maxWords + 1);
  const shortPool = pool.filter((w) => w.length <= 6);
  const source = shortPool.length >= 3 ? shortPool : pool;
  return Array.from({ length: count }, () => pick(source, rng)).join(" ");
}

/** 1-3 stars from customers served in one shift. */
export const snackStars = (served: number): number =>
  served >= 15 ? 3 : served >= 8 ? 2 : served > 0 ? 1 : 0;

export const snackIsOver = (s: SnackState): boolean => s.strikes >= MAX_STRIKES;

export { pick as pickRandom };
