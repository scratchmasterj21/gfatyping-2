import { callApi } from "../../api-client";
import { invalidateCoinQueries } from "../../queries/coins";
import { getUserDocShared } from "../../utils/shared-user-doc";
import {
  FREE_HEROES,
  HERO_SETS,
  HeroClass,
  HeroSetInfo,
  setOfHero,
} from "./quest-rules";

/**
 * Monster Quest heroes you buy with coins. Prices mirror api/_lib/catalogs.ts
 * (CATALOGS.questHero, QUEST_HERO_SETS) - the server decides.
 */
export const QUEST_HERO_PRICE = 90;
/** a whole set at once (less if you own some of it already) */
export const QUEST_SET_PRICE = 300;

export function questSetPrice(missing: number): number {
  return Math.min(QUEST_SET_PRICE, missing * QUEST_HERO_PRICE);
}

/** TanStack query key (also in COIN_QUERY_KEYS). */
export const QUEST_HEROES_KEY = "questHeroState";

export type QuestHeroState = {
  coins: number;
  /** bought heroes */
  owned: HeroClass[];
  /** Adventure Map: stage id -> best stars (1-3) */
  mapStars: Record<string, number>;
  /** Boss Rush cleared once (the 🏆 Boss Slayer title) */
  rushCleared: boolean;
  /** Hero Trials: hero -> best stars (1-3) */
  trialStars: Record<string, number>;
};

/** Boss Rush first clear. Mirrors BOSS_RUSH_CHEST in api/claim-reward.ts. */
export const BOSS_RUSH_CHEST = 50;

const BOUGHT: HeroClass[] = HERO_SETS.flatMap((s) => s.heroes);

/** A map of numbers from the user doc (anything else dropped). */
function numbers(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    if (typeof v === "number") out[k] = v;
  }
  return out;
}

export function questHeroStateFromDoc(
  data: Record<string, unknown> | undefined,
): QuestHeroState {
  const raw = (data?.["ownedQuestHeroes"] ?? {}) as Record<string, unknown>;
  const rawStars = (data?.["questMapStars"] ?? {}) as Record<string, unknown>;
  const mapStars = numbers(rawStars);
  const trialStars = numbers(data?.["heroTrialStars"]);
  return {
    coins: (data?.["coins"] as number | undefined) ?? 0,
    owned: BOUGHT.filter((h) => raw[h] === true),
    mapStars,
    rushCleared: data?.["bossRushCleared"] === true,
    trialStars,
  };
}

export async function getQuestHeroState(uid: string): Promise<QuestHeroState> {
  const snap = await getUserDocShared(uid);
  return questHeroStateFromDoc(snap.exists() ? snap.data() : undefined);
}

export const isFreeHero = (cls: HeroClass): boolean =>
  (FREE_HEROES as HeroClass[]).includes(cls);

/** Free heroes always; bought ones only if owned (and not switched off). */
export function canPlayHero(
  cls: HeroClass,
  owned: readonly HeroClass[],
  heroesOff: boolean,
): boolean {
  return isFreeHero(cls) || (!heroesOff && owned.includes(cls));
}

/** Full-set bonus: you own every hero in the set. */
export function ownsFullSet(
  set: HeroSetInfo,
  owned: readonly HeroClass[],
): boolean {
  return set.heroes.every((h) => owned.includes(h));
}

/** Titles earned from full sets (shown in the hero picker). */
export function setTitles(owned: readonly HeroClass[]): string[] {
  return HERO_SETS.filter((s) => ownsFullSet(s, owned)).map((s) => s.title);
}

export const fullSetOf = (
  cls: HeroClass,
  owned: readonly HeroClass[],
): boolean => {
  const set = setOfHero(cls);
  return set !== undefined && ownsFullSet(set, owned);
};

/** Buys one hero, or a whole set with "set:<id>" - checked server-side. */
export async function buyQuestHero(
  itemId: HeroClass | `set:${string}`,
): Promise<{ ok: boolean; reason?: string }> {
  try {
    const result = await callApi<{ ok: boolean; reason?: string }>(
      "/api/buy-item",
      { shop: "questHero", itemId },
    );
    if (result.ok) invalidateCoinQueries();
    return result;
  } catch (e) {
    console.error("Failed to buy a quest hero:", e);
    return { ok: false, reason: "Something went wrong" };
  }
}

/**
 * Adventure Map stage result: saves the best stars and pays a chest on the
 * first clear / first 3 stars (checked server-side against lessons).
 */
export async function claimQuestMapStage(
  stageId: string,
  stars: number,
): Promise<{ stars: Record<string, number>; coins: number } | null> {
  try {
    const result = await callApi<{
      stars: Record<string, number>;
      coins: number;
    }>("/api/claim-reward", {
      type: "questMap",
      category: stageId,
      score: stars,
    });
    if (result.coins > 0) invalidateCoinQueries();
    return result;
  } catch (e) {
    console.error("Failed to save a map stage:", e);
    return null;
  }
}

/** Hero Trial result: saves the best stars, coins for each new star. */
export async function claimHeroTrial(
  hero: HeroClass,
  stars: number,
): Promise<{ stars: Record<string, number>; coins: number } | null> {
  try {
    const result = await callApi<{
      stars: Record<string, number>;
      coins: number;
    }>("/api/claim-reward", {
      type: "heroTrial",
      category: hero,
      score: stars,
    });
    if (result.coins > 0) invalidateCoinQueries();
    return result;
  } catch (e) {
    console.error("Failed to save a hero trial:", e);
    return null;
  }
}

/** Boss Rush first clear: the one-time chest (server checks All Keys). */
export async function claimBossRush(): Promise<{
  claimed: boolean;
  coins: number;
} | null> {
  try {
    const result = await callApi<{ claimed: boolean; coins: number }>(
      "/api/claim-reward",
      { type: "bossRush" },
    );
    if (result.coins > 0) invalidateCoinQueries();
    return result;
  } catch (e) {
    console.error("Failed to claim the Boss Rush chest:", e);
    return null;
  }
}

/** Quest words follow lesson progress (shared with every game). */
export {
  LEVEL_STEPS as QUEST_LEVEL_STEPS,
  levelLock as questLevelLock,
  wordLevelFor as questLevelFor,
} from "../game-level";
