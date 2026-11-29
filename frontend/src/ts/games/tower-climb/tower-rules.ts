import type { DifficultyOption } from "../components/DifficultySegmented";

export type TowerDifficulty = DifficultyOption & {
  seconds: number;
  /** Floors Tappy slides down after too many cracks. */
  slideFloors: number;
};

export const TOWER_DIFFICULTIES: TowerDifficulty[] = [
  {
    label: "Easy",
    hint: "90 sec · gentle slides",
    seconds: 90,
    slideFloors: 1,
  },
  { label: "Medium", hint: "60 sec", seconds: 60, slideFloors: 2 },
  { label: "Hard", hint: "45 sec · big slides", seconds: 45, slideFloors: 3 },
];

export const CRACKS_TO_SLIDE = 3;
/** Every Nth perfect word in a row is a double jump. */
export const STREAK_FOR_DOUBLE = 5;

export type TowerState = {
  floor: number;
  highest: number;
  cracks: number;
  streak: number;
  words: number;
  typos: number;
  doubleJumps: number;
  /** times the cracks filled up (checkpoint saves count too) */
  slides: number;
};

export const initialTower = (): TowerState => ({
  floor: 0,
  highest: 0,
  cracks: 0,
  streak: 0,
  words: 0,
  typos: 0,
  doubleJumps: 0,
  slides: 0,
});

/** Every 10th floor is a checkpoint ledge: slides stop there. */
export const CHECKPOINT_EVERY = 10;
export const lastCheckpoint = (floor: number): number =>
  Math.floor(Math.max(0, floor) / CHECKPOINT_EVERY) * CHECKPOINT_EVERY;

/**
 * A finished word. `clean` = no typo while typing it; only clean words grow
 * the streak, and every STREAK_FOR_DOUBLE clean words in a row jumps twice.
 */
export function towerOnWord(s: TowerState, clean: boolean): TowerState {
  const streak = clean ? s.streak + 1 : 0;
  const double = clean && streak % STREAK_FOR_DOUBLE === 0;
  const floor = s.floor + (double ? 2 : 1);
  return {
    ...s,
    floor,
    highest: Math.max(s.highest, floor),
    streak,
    words: s.words + 1,
    doubleJumps: s.doubleJumps + (double ? 1 : 0),
  };
}

/**
 * A typo cracks the block; enough cracks and Tappy slides down, but never
 * below the last checkpoint. `saved` = the checkpoint stopped the slide.
 */
export function towerOnTypo(
  s: TowerState,
  slideFloors: number,
  cracksToSlide = CRACKS_TO_SLIDE,
): { state: TowerState; slid: boolean; saved: boolean } {
  const cracks = s.cracks + 1;
  const base = { ...s, streak: 0, typos: s.typos + 1 };
  if (cracks >= cracksToSlide) {
    const floor = Math.max(lastCheckpoint(s.floor), s.floor - slideFloors);
    return {
      state: { ...base, cracks: 0, floor, slides: s.slides + 1 },
      slid: true,
      saved: floor > s.floor - slideFloors && floor > 0,
    };
  }
  return { state: { ...base, cracks }, slid: false, saved: false };
}

/** Height counts most; careful typing adds a bonus. */
export function towerScore(s: TowerState): number {
  const accuracy = s.words === 0 ? 0 : s.words / (s.words + s.typos);
  return s.highest * 10 + Math.round(accuracy * s.words * 2);
}

/** 1-3 stars from the highest floor, scaled to the round length. */
export function towerStars(highest: number, seconds: number): number {
  if (highest <= 0) return 0;
  if (highest >= Math.round(seconds / 4)) return 3;
  if (highest >= Math.round(seconds / 8)) return 2;
  return 1;
}

/** Clean words out of all tries, 0-100. */
export const towerAccuracy = (s: TowerState): number =>
  s.words === 0 ? 0 : Math.round((s.words / (s.words + s.typos)) * 100);

// ---------------------------------------------------------------- stages

export type TowerStage = {
  n: number;
  name: string;
  /** target floor on a 60-second climb (scaled to the round length) */
  floors60: number;
  /** a longer word every 5th floor */
  wobbly: boolean;
  /** cracks before a slide */
  cracks: number;
  /** extra floors lost on a slide */
  extraSlide: number;
};

export const STAGE_ACCURACY = 90;

const stage = (
  n: number,
  name: string,
  floors60: number,
  twist: Partial<Pick<TowerStage, "wobbly" | "cracks" | "extraSlide">> = {},
): TowerStage => ({
  n,
  name,
  floors60,
  wobbly: twist.wobbly ?? false,
  cracks: twist.cracks ?? CRACKS_TO_SLIDE,
  extraSlide: twist.extraSlide ?? 0,
});

/** 10 stages: higher targets, then twists. */
export const TOWER_STAGES: TowerStage[] = [
  stage(1, "First Steps", 6),
  stage(2, "Up We Go", 8),
  stage(3, "Wobbly Blocks", 10, { wobbly: true }),
  stage(4, "Thin Ice", 11, { cracks: 2 }),
  stage(5, "Windy Day", 12, { wobbly: true }),
  stage(6, "Big Slides", 13, { extraSlide: 1 }),
  stage(7, "Shaky Tower", 14, { wobbly: true, cracks: 2 }),
  stage(8, "Steep Climb", 15, { wobbly: true, extraSlide: 1 }),
  stage(9, "Storm Clouds", 16, { wobbly: true, cracks: 2 }),
  stage(10, "Sky Castle", 18, { wobbly: true, cracks: 2, extraSlide: 1 }),
];

export const towerStage = (n: number | null): TowerStage | undefined =>
  n === null ? undefined : TOWER_STAGES.find((s) => s.n === n);

/** Target floor, fair across round lengths (90s climbs higher than 45s). */
export const stageTarget = (s: TowerStage, seconds: number): number =>
  Math.max(3, Math.round((s.floors60 * seconds) / 60));

/** One short line for the stage picker (targets per speed). */
export function stageGoal(s: TowerStage): string {
  const twists = [
    s.wobbly ? "wobbly blocks" : "",
    s.cracks < CRACKS_TO_SLIDE ? `${s.cracks} cracks to slide` : "",
    s.extraSlide > 0 ? "bigger slides" : "",
  ].filter((t) => t !== "");
  const floors = TOWER_DIFFICULTIES.map(
    (d) => `${stageTarget(s, d.seconds)} ${d.label}`,
  ).join(" · ");
  const twist = twists.length > 0 ? ` - ${twists.join(", ")}` : "";
  return `Reach floor ${floors}${twist}`;
}

/** The 3 stage goals, met or not. */
export function stageGoals(
  s: TowerState,
  target: number,
): { label: string; met: boolean }[] {
  const reached = s.highest >= target;
  return [
    { label: `Reach floor ${target}`, met: reached },
    {
      label: `${STAGE_ACCURACY}% accuracy`,
      met: reached && towerAccuracy(s) >= STAGE_ACCURACY,
    },
    { label: "No slides", met: reached && s.slides === 0 },
  ];
}

/** 0 = target missed; 1 target; 2 + accuracy; 3 + accuracy and no slides. */
export function towerStageStars(s: TowerState, target: number): number {
  if (s.highest < target) return 0;
  if (towerAccuracy(s) < STAGE_ACCURACY) return 1;
  return s.slides === 0 ? 3 : 2;
}

/** Wobbly floors (every 5th) get a long word. */
export const isWobblyFloor = (floor: number): boolean =>
  floor > 0 && floor % 5 === 0;

/** The longest quarter of the words (at least one). */
export function longWords(words: string[]): string[] {
  const sorted = [...new Set(words)].sort(
    (a, b) => b.length - a.length || a.localeCompare(b),
  );
  return sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 4)));
}

// ---------------------------------------------------------------- daily

/** Daily Climb: Medium for everyone, Hard if Medium is easier than your level. */
export const DAILY_TOWER_LEVEL = "Medium";
export const DAILY_TOWER_MAX = 3000;

export const dailyTowerSeed = (day: number): number =>
  (Math.imul(day, 2654435761) ^ 0x70e3) >>> 0;
