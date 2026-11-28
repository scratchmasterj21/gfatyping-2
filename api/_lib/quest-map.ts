/**
 * Monster Quest Adventure Map stages. Mirrors MAP_WORLDS / MAP_CHEST in
 * frontend/src/ts/games/monster-quest/quest-map.ts: a stage is a lesson id
 * (open once that lesson is completed) or `${group}-boss` (open once every
 * lesson in the group is).
 */
export const QUEST_MAP_GROUPS: Record<string, string[]> = {
  "home-row": [
    "home-index",
    "home-middle",
    "home-ring",
    "home-pinky",
    "home-reach",
    "home-all",
    "home-words",
  ],
  "top-row": [
    "top-index",
    "top-middle",
    "top-ring",
    "top-pinky",
    "top-all",
    "top-home",
    "top-words",
  ],
  "bottom-row": [
    "bottom-index",
    "bottom-middle",
    "bottom-ring",
    "bottom-pinky",
    "bottom-all",
    "bottom-home",
    "bottom-words",
  ],
  "all-keys": [
    "all-keys-1",
    "all-keys-2",
    "all-keys-3",
    "all-keys-4",
    "all-keys-5",
    "all-keys-6",
  ],
  "common-words": ["common-words-1", "common-words-2", "common-words-3"],
  "hand-drills": ["hand-drills-left", "hand-drills-right"],
  "connected-text": [
    "connected-text-1",
    "connected-text-2",
    "connected-text-3",
  ],
};

export const QUEST_MAP_CHEST = {
  clear: 10,
  stars: 5,
  bossClear: 25,
  bossStars: 10,
} as const;

/** The lessons a stage needs, or undefined for an unknown stage. */
export function questMapStageLessons(stageId: string): string[] | undefined {
  if (stageId.endsWith("-boss")) {
    return QUEST_MAP_GROUPS[stageId.slice(0, -"-boss".length)];
  }
  return Object.values(QUEST_MAP_GROUPS).some((ids) => ids.includes(stageId))
    ? [stageId]
    : undefined;
}

/** Coins for raising a stage from `old` to `stars` (best stars only). */
export function questMapPayout(
  stageId: string,
  old: number,
  stars: number,
): number {
  const boss = stageId.endsWith("-boss");
  let coins = 0;
  if (old < 1 && stars >= 1) {
    coins += boss ? QUEST_MAP_CHEST.bossClear : QUEST_MAP_CHEST.clear;
  }
  if (old < 3 && stars >= 3) {
    coins += boss ? QUEST_MAP_CHEST.bossStars : QUEST_MAP_CHEST.stars;
  }
  return coins;
}
