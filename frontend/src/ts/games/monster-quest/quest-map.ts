import { getWordListOptions } from "../word-defender/systems/vocab-pool";
import {
  buildParty,
  HeroClass,
  HeroState,
  LandId,
  LANDS,
  MonsterKind,
  QuestDifficulty,
  questDifficultyFor,
  QuestSetup,
} from "./quest-rules";

/**
 * Adventure Map: each lesson is a stage, each lesson group a world in one of
 * the lands, with the land's boss at the end. A stage opens when its lesson
 * is done (the boss when the whole group is), and uses that lesson's words -
 * so the only way forward is doing new lessons.
 *
 * Coins: api/claim-reward.ts (type "questMap") pays a chest on a stage's
 * first clear and on its first 3 stars, and keeps the best stars in
 * questMapStars on the user doc. Keep MAP_WORLDS in sync with
 * api/_lib/quest-map.ts.
 */

export type MapWorld = {
  /** lesson group id */
  group: string;
  name: string;
  land: LandId;
  /** monster strength for this world (the words come from the lessons) */
  level: "Easy" | "Medium" | "Hard";
  lessons: { id: string; name: string }[];
};

export const MAP_WORLDS: MapWorld[] = [
  {
    group: "home-row",
    name: "Home Row",
    land: "forest",
    level: "Easy",
    lessons: [
      { id: "home-index", name: "Index (f j)" },
      { id: "home-middle", name: "Middle (d k)" },
      { id: "home-ring", name: "Ring (s l)" },
      { id: "home-pinky", name: "Pinky (a ;)" },
      { id: "home-reach", name: "Index reach (g h)" },
      { id: "home-all", name: "Full home row" },
      { id: "home-words", name: "Word review" },
    ],
  },
  {
    group: "top-row",
    name: "Top Row",
    land: "mountain",
    level: "Easy",
    lessons: [
      { id: "top-index", name: "Index (r t y u)" },
      { id: "top-middle", name: "Middle (e i)" },
      { id: "top-ring", name: "Ring (w o)" },
      { id: "top-pinky", name: "Pinky (q p)" },
      { id: "top-all", name: "Full top row" },
      { id: "top-home", name: "Top + home row" },
      { id: "top-words", name: "Word review" },
    ],
  },
  {
    group: "bottom-row",
    name: "Bottom Row",
    land: "castle",
    level: "Medium",
    lessons: [
      { id: "bottom-index", name: "Index (v b n m)" },
      { id: "bottom-middle", name: "Middle (c ,)" },
      { id: "bottom-ring", name: "Ring (x .)" },
      { id: "bottom-pinky", name: "Pinky (z /)" },
      { id: "bottom-all", name: "Full bottom row" },
      { id: "bottom-home", name: "Bottom + home row" },
      { id: "bottom-words", name: "Word review" },
    ],
  },
  {
    group: "all-keys",
    name: "All Keys",
    land: "ruins",
    level: "Medium",
    lessons: [
      { id: "all-keys-1", name: "Warm up + words" },
      { id: "all-keys-2", name: "Longer letter groups" },
      { id: "all-keys-3", name: "Real words" },
      { id: "all-keys-4", name: "10k word mix" },
      { id: "all-keys-5", name: "Long words" },
      { id: "all-keys-6", name: "Rapid fire" },
    ],
  },
  {
    group: "common-words",
    name: "Common Words",
    land: "peaks",
    level: "Hard",
    lessons: [
      { id: "common-words-1", name: "Common words 1" },
      { id: "common-words-2", name: "Common words 2" },
      { id: "common-words-3", name: "Common words 3" },
    ],
  },
  {
    group: "hand-drills",
    name: "Hand Drills",
    land: "jungle",
    level: "Hard",
    lessons: [
      { id: "hand-drills-left", name: "Left hand" },
      { id: "hand-drills-right", name: "Right hand" },
    ],
  },
  {
    group: "connected-text",
    name: "Connected Text",
    land: "canyon",
    level: "Hard",
    lessons: [
      { id: "connected-text-1", name: "Connected text 1" },
      { id: "connected-text-2", name: "Connected text 2" },
      { id: "connected-text-3", name: "Connected text 3" },
    ],
  },
];

export type MapStage = {
  /** lesson id, or `${group}-boss` */
  id: string;
  name: string;
  world: MapWorld;
  boss?: MonsterKind;
};

export const bossStageId = (group: string): string => `${group}-boss`;

/** Every stage in map order. */
export const MAP_STAGES: MapStage[] = MAP_WORLDS.flatMap((w) => [
  ...w.lessons.map((l) => ({ id: l.id, name: l.name, world: w })),
  {
    id: bossStageId(w.group),
    name: `Boss: ${LANDS[w.land].name}`,
    world: w,
    boss: LANDS[w.land].bosses[0] as MonsterKind,
  },
]);

export const stageById = (id: string): MapStage | undefined =>
  MAP_STAGES.find((s) => s.id === id);

/** A stage is open once its lesson is done (a boss: all its world's lessons). */
export function stageOpen(
  stage: MapStage,
  lessonDone: (lessonId: string) => boolean,
): boolean {
  return stage.boss === undefined
    ? lessonDone(stage.id)
    : stage.world.lessons.every((l) => lessonDone(l.id));
}

/** First clear / first 3 stars chests. Mirrors api/_lib/quest-map.ts. */
export const MAP_CHEST = {
  clear: 10,
  stars: 5,
  bossClear: 25,
  bossStars: 10,
} as const;

/** 0 = lost; won: 1, everyone standing 2, everyone standing and healthy 3. */
export function stageStars(won: boolean, heroes: HeroState[]): number {
  if (!won) return 0;
  const standing = heroes.filter((h) => h.hp > 0);
  if (standing.length < heroes.length) return 1;
  const health =
    heroes.reduce((sum, h) => sum + h.hp / h.maxHp, 0) / heroes.length;
  return health >= 0.5 ? 3 : 2;
}

/** The lesson's words (a boss: the whole world's), as monster words. */
async function stageWords(stage: MapStage): Promise<string[]> {
  const id = stage.boss === undefined ? stage.id : stage.world.group;
  const option = getWordListOptions().find((o) => o.id === id);
  const words = (await option?.getWords()) ?? [];
  return words.length > 0 ? words : ["fun"];
}

/** Monster strength from the world, words from the lesson. */
export async function stageDifficulty(
  stage: MapStage,
): Promise<QuestDifficulty> {
  const base = questDifficultyFor(stage.world.level);
  const words = await stageWords(stage);
  // skills ask for the longer words in the lesson
  const longer = [...words].sort((a, b) => b.length - a.length);
  const skillWords = longer.slice(0, Math.max(6, Math.ceil(words.length / 2)));
  return { ...base, words, skillWords };
}

/** A solo stage with computer helpers. */
export async function stageSetup(
  stage: MapStage,
  player: { uid: string; name: string; cls: HeroClass },
  seed: number,
): Promise<QuestSetup> {
  return {
    seed,
    difficulty: await stageDifficulty(stage),
    party: buildParty([player]),
    stage: {
      id: stage.id,
      land: stage.world.land,
      ...(stage.boss === undefined ? {} : { boss: stage.boss }),
    },
  };
}
