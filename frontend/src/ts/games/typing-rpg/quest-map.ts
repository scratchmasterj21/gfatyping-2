import { FLOORS, type MonsterKind } from "./wave-appearance";

/**
 * Typing Quest map: the 4 floors as areas. Each area is 2 waves of its own
 * monsters and then its boss. Areas open with lessons; stars are saved as
 * arcadeStars "qmap-{1..4}" (api/_lib/arcade.ts, 5 coins per new star).
 * The monster book (every floor's 4 monsters + the 4 bosses) is
 * "qbook-{1..20}" (2 coins per new entry).
 */

export type AreaBoss = {
  name: string;
  kind: MonsterKind;
  hp: number;
  attack: number;
};

export type Area = {
  /** 0-3 = floor index */
  index: number;
  name: string;
  emoji: string;
  tip: string;
  /** lesson group to finish first (undefined = always open) */
  requires?: string;
  requiresName?: string;
  boss: AreaBoss;
};

export const AREAS: Area[] = [
  {
    index: 0,
    name: FLOORS[0].name,
    emoji: "🌳",
    tip: "Leafy paths and sneaky bats",
    boss: { name: "Slime King", kind: "slime", hp: 60, attack: 4 },
  },
  {
    index: 1,
    name: FLOORS[1].name,
    emoji: "💎",
    tip: "Shiny caves and huge golems",
    requires: "home-row",
    requiresName: "Home Row",
    boss: { name: "Golem Giant", kind: "golem", hp: 75, attack: 5 },
  },
  {
    index: 2,
    name: FLOORS[2].name,
    emoji: "🔥",
    tip: "Hot rocks - not every chest is a chest!",
    requires: "top-row",
    requiresName: "Top Row",
    boss: { name: "Imp Chief", kind: "imp", hp: 90, attack: 5 },
  },
  {
    index: 3,
    name: FLOORS[3].name,
    emoji: "🌙",
    tip: "Spooky ruins where words fade away",
    requires: "bottom-row",
    requiresName: "Bottom Row",
    boss: { name: "Ghost Queen", kind: "ghost", hp: 105, attack: 6 },
  },
];

/** Waves in an area: 2 monster waves, then the boss (wave 3). */
export const AREA_WAVES = 3;
export const AREA_BOSS_WAVE = 3;
/** Monsters in each area wave (the boss wave is just the boss). */
export const areaMonsterCount = (wave: number): number =>
  wave >= AREA_BOSS_WAVE ? 1 : wave === 1 ? 3 : 4;
/** How hard an area wave is, on the endless-wave scale (turn time, HP). */
export const areaDifficultyWave = (area: number, wave: number): number =>
  area * 2 + Math.min(wave, AREA_WAVES);

export const COINS_PER_AREA_STAR = 5;

/**
 * Stars for an area run: beat the boss, then finish with at least half
 * your HP, then win without using a heal.
 */
export function areaStars(r: {
  cleared: boolean;
  hp: number;
  maxHp: number;
  healsUsed: number;
}): number {
  if (!r.cleared) return 0;
  let stars = 1;
  if (r.hp * 2 >= r.maxHp) stars++;
  if (r.healsUsed === 0) stars++;
  return stars;
}

/** Area open? Area 1 always; the rest after their lesson group. */
export const areaOpen = (
  area: Area,
  groupDone: (groupId: string) => boolean,
): boolean => area.requires === undefined || groupDone(area.requires);

// ---------------------------------------------------------------- book

export type BookEntry = {
  /** 1-20 (saved as qbook-{id}) */
  id: number;
  name: string;
  kind: MonsterKind;
  floorIndex: number;
  boss: boolean;
};

export const BOOK: BookEntry[] = [
  ...FLOORS.flatMap((floor, f) =>
    floor.creatures.map((name, i) => ({
      id: f * 4 + i + 1,
      name,
      kind: floor.kinds[i] as MonsterKind,
      floorIndex: f,
      boss: false,
    })),
  ),
  ...AREAS.map((a, i) => ({
    id: 17 + i,
    name: a.boss.name,
    kind: a.boss.kind,
    floorIndex: a.index,
    boss: true,
  })),
];

/** The book entry for a monster you beat ("Deep" monsters count too). */
export function bookIdFor(m: {
  name: string;
  kind: MonsterKind;
  floorIndex: number;
  boss?: boolean;
}): number | undefined {
  const name = m.name.replace(/^Deep /, "");
  return BOOK.find(
    (e) =>
      e.boss === (m.boss === true) &&
      e.name === name &&
      e.floorIndex === m.floorIndex,
  )?.id;
}

export const BOOK_COINS = 2;
