import { useQuery } from "@tanstack/solid-query";
import { collection, doc, setDoc } from "firebase/firestore";

import { callApi } from "../../api-client";
import { getDb } from "../../firebase";
import { queryClient } from "../../queries";
import { invalidateCoinQueries } from "../../queries/coins";
import { getUserId, isAuthenticated } from "../../states/core";
import { getUserDocShared } from "../../utils/shared-user-doc";

/**
 * Shared progress for the small arcade games (Snack Shop, Tower Climb,
 * Fruit Ninja, Echo Keys, Word Bomb, Four in a Row).
 *
 * - Items bought with coins: ownedArcadeItems (economy, api/buy-item shop
 *   "arcade"; prices mirror api/_lib/catalogs.ts).
 * - Picked looks per game: arcadeLooks.{game} (cosmetic, client-written).
 * - Stage stars / fruit book: arcadeStars.{game}-{n} (economy, api/claim-reward
 *   type "arcadeStars", 2 coins per new star; mirrors api/_lib/arcade.ts).
 * One user-doc read, cached 5 min (shared with other user-doc readers).
 */
export type ArcadeGame =
  | "snack"
  | "tower"
  | "fruit"
  | "echo"
  | "bomb"
  | "four"
  // Typing Quest map areas (stars) and monster book (1 = found)
  | "qmap"
  | "qbook";

/** Stage count per game; stars are saved under `${game}-${1..n}`. */
export const ARCADE_STAGES = {
  snack: 10,
  tower: 10,
  echo: 10,
  fruit: 12,
  qmap: 4,
  qbook: 20,
};
export const ARCADE_COINS_PER_STAR = 2;

export type LessonGroup = "home-row" | "top-row" | "bottom-row";
const GROUP_NAMES: Record<LessonGroup, string> = {
  "home-row": "Home Row",
  "top-row": "Top Row",
  "bottom-row": "Bottom Row",
};

export type ArcadeItem = {
  /** `${game}-${look}` */
  id: string;
  game: ArcadeGame;
  /** look / upgrade name inside the game (id without the game prefix) */
  key: string;
  price: number;
  name: string;
  emoji: string;
  tip: string;
  /** "look" = pick one; "upgrade" / "decor" = always on once bought */
  kind: "look" | "upgrade" | "decor";
  requires?: LessonGroup;
};

const item = (
  game: ArcadeGame,
  key: string,
  price: number,
  kind: ArcadeItem["kind"],
  name: string,
  emoji: string,
  tip: string,
  requires?: LessonGroup,
): ArcadeItem => ({
  id: `${game}-${key}`,
  game,
  key,
  price,
  kind,
  name,
  emoji,
  tip,
  requires,
});

export const ARCADE_ITEMS: ArcadeItem[] = [
  item(
    "snack",
    "chairs",
    50,
    "upgrade",
    "Comfy Chairs",
    "🪑",
    "Customers wait 2 seconds longer",
    "home-row",
  ),
  item(
    "snack",
    "tipjar",
    60,
    "upgrade",
    "Tip Jar",
    "🫙",
    "+20% points for every order",
    "top-row",
  ),
  item(
    "snack",
    "bell",
    70,
    "upgrade",
    "Service Bell",
    "🛎️",
    "The first customer who leaves comes back",
    "bottom-row",
  ),
  item(
    "snack",
    "plant",
    15,
    "decor",
    "Big Plant",
    "🪴",
    "A leafy friend by the door",
  ),
  item(
    "snack",
    "fishbowl",
    25,
    "decor",
    "Fish Bowl",
    "🐠",
    "A goldfish on the counter",
  ),
  item(
    "snack",
    "jukebox",
    35,
    "decor",
    "Jukebox",
    "🎵",
    "Music notes float around",
  ),
  item("snack", "neon", 45, "decor", "Neon Sign", "💡", "A glowing OPEN sign"),
  item("tower", "ice", 30, "look", "Ice Tower", "🧊", "Frosty blue blocks"),
  item("tower", "lava", 40, "look", "Lava Tower", "🌋", "Hot glowing blocks"),
  item(
    "tower",
    "space",
    50,
    "look",
    "Space Tower",
    "🪐",
    "Starry purple blocks",
  ),
  item("tower", "gold", 60, "look", "Gold Tower", "👑", "Shiny gold blocks"),
  item(
    "fruit",
    "fire",
    30,
    "look",
    "Fire Blade",
    "🔥",
    "A blazing slice trail",
  ),
  item("fruit", "ice", 30, "look", "Ice Blade", "❄️", "A frosty slice trail"),
  item(
    "fruit",
    "rainbow",
    50,
    "look",
    "Rainbow Blade",
    "🌈",
    "Every colour at once",
  ),
  item("echo", "candy", 25, "look", "Candy Pads", "🍬", "Sweet pastel keys"),
  item("echo", "neon", 40, "look", "Neon Pads", "✨", "Glowing arcade keys"),
  item(
    "bomb",
    "melon",
    25,
    "look",
    "Melon Bomb",
    "🍉",
    "A juicy watermelon bomb",
  ),
  item(
    "bomb",
    "pumpkin",
    35,
    "look",
    "Pumpkin Bomb",
    "🎃",
    "A spooky pumpkin bomb",
  ),
  item("bomb", "star", 35, "look", "Star Bomb", "⭐", "A sparkly star bomb"),
  item(
    "bomb",
    "rocket",
    50,
    "look",
    "Rocket Bomb",
    "🚀",
    "A zooming rocket bomb",
  ),
  item(
    "four",
    "candy",
    25,
    "look",
    "Candy Board",
    "🍭",
    "Pink board, candy pieces",
  ),
  item(
    "four",
    "ocean",
    35,
    "look",
    "Ocean Board",
    "🌊",
    "Deep blue board, shell pieces",
  ),
  item(
    "four",
    "space",
    50,
    "look",
    "Space Board",
    "🌌",
    "Starry board, planet pieces",
  ),
];

export const arcadeItem = (id: string): ArcadeItem | undefined =>
  ARCADE_ITEMS.find((i) => i.id === id);
export const arcadeItemsFor = (game: ArcadeGame): ArcadeItem[] =>
  ARCADE_ITEMS.filter((i) => i.game === game);
export const groupName = (g: LessonGroup): string => GROUP_NAMES[g];

/** TanStack query key (also in COIN_QUERY_KEYS). */
export const ARCADE_KEY = "arcadeState";

export type ArcadeState = {
  coins: number;
  /** owned item ids */
  owned: string[];
  /** picked look per game ("classic" = the free one) */
  looks: Partial<Record<ArcadeGame, string>>;
  /** `${game}-${n}` -> best stars (fruit book: 1 = found) */
  stars: Record<string, number>;
};

const EMPTY: ArcadeState = { coins: 0, owned: [], looks: {}, stars: {} };

const numbers = (raw: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries((raw ?? {}) as Record<string, unknown>).filter(
      (e): e is [string, number] => typeof e[1] === "number",
    ),
  );

export function arcadeStateFromDoc(
  data: Record<string, unknown> | undefined,
): ArcadeState {
  const raw = (data?.["ownedArcadeItems"] ?? {}) as Record<string, unknown>;
  const owned = ARCADE_ITEMS.filter((i) => raw[i.id] === true).map((i) => i.id);
  const rawLooks = (data?.["arcadeLooks"] ?? {}) as Record<string, unknown>;
  const looks: Partial<Record<ArcadeGame, string>> = {};
  for (const [game, look] of Object.entries(rawLooks)) {
    if (typeof look === "string" && owned.includes(`${game}-${look}`)) {
      looks[game as ArcadeGame] = look;
    }
  }
  return {
    coins: (data?.["coins"] as number | undefined) ?? 0,
    owned,
    looks,
    stars: numbers(data?.["arcadeStars"]),
  };
}

export type Arcade = {
  state: () => ArcadeState;
  ready: () => boolean;
  owns: (id: string) => boolean;
  /** picked look for a game, "classic" when none */
  look: (game: ArcadeGame) => string;
  /** upgrade / decor keys this player owns for a game */
  perks: (game: ArcadeGame) => string[];
  stars: (game: ArcadeGame, n: number) => number;
};

export function useArcade(enabled: () => boolean): Arcade {
  const query = useQuery(() => ({
    queryKey: [ARCADE_KEY, getUserId()],
    queryFn: async (): Promise<ArcadeState> => {
      const uid = getUserId();
      if (uid === null) return EMPTY;
      const snap = await getUserDocShared(uid);
      return arcadeStateFromDoc(snap.exists() ? snap.data() : undefined);
    },
    enabled: enabled() && isAuthenticated(),
    staleTime: 5 * 60 * 1000,
  }));
  const state = (): ArcadeState => query.data ?? EMPTY;
  return {
    state,
    ready: () => !isAuthenticated() || query.data !== undefined,
    owns: (id) => state().owned.includes(id),
    look: (game) => state().looks[game] ?? "classic",
    perks: (game) =>
      arcadeItemsFor(game)
        .filter((i) => i.kind !== "look" && state().owned.includes(i.id))
        .map((i) => i.key),
    stars: (game, n) => state().stars[`${game}-${n}`] ?? 0,
  };
}

export async function buyArcadeItem(
  itemId: string,
): Promise<{ ok: boolean; reason?: string }> {
  try {
    const result = await callApi<{ ok: boolean; reason?: string }>(
      "/api/buy-item",
      { shop: "arcade", itemId },
    );
    if (result.ok) invalidateCoinQueries();
    return result;
  } catch (e) {
    console.error("Failed to buy an arcade item:", e);
    return { ok: false, reason: "Something went wrong" };
  }
}

/** Pick a game's look (own doc, cosmetic). "classic" = the free look. */
export async function setArcadeLook(
  game: ArcadeGame,
  look: string,
): Promise<void> {
  const uid = getUserId();
  if (uid === null) return;
  queryClient.setQueryData<ArcadeState>([ARCADE_KEY, uid], (old) =>
    old === undefined ? old : { ...old, looks: { ...old.looks, [game]: look } },
  );
  await setDoc(
    doc(collection(getDb(), "users"), uid),
    { arcadeLooks: { [game]: look } },
    { merge: true },
  );
}

/**
 * Save a stage result (or a fruit-book find, stars = 1). Returns the coins
 * paid for new stars (0 when signed out or nothing new).
 */
export async function claimArcadeStars(
  game: ArcadeGame,
  n: number,
  stars: number,
): Promise<number> {
  const key = `${game}-${n}`;
  const uid = getUserId();
  if (uid === null || !isAuthenticated() || stars <= 0) return 0;
  const before =
    queryClient.getQueryData<ArcadeState>([ARCADE_KEY, uid])?.stars[key] ?? 0;
  if (stars <= before) return 0;
  queryClient.setQueryData<ArcadeState>([ARCADE_KEY, uid], (old) =>
    old === undefined ? old : { ...old, stars: { ...old.stars, [key]: stars } },
  );
  try {
    const r = await callApi<{ stars: Record<string, number>; coins: number }>(
      "/api/claim-reward",
      { type: "arcadeStars", category: key, score: stars },
    );
    if (r.coins > 0) invalidateCoinQueries();
    return r.coins;
  } catch (e) {
    console.error("Failed to save arcade stars:", e);
    return 0;
  }
}

/** Stage n is open once stage n-1 has a star (stage 1 always). */
export const stageOpen = (
  arcade: Arcade,
  game: ArcadeGame,
  n: number,
): boolean => n <= 1 || arcade.stars(game, n - 1) > 0;
