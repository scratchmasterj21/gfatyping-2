/**
 * Arcade progress for the small games: Snack Shop days, Tower Climb stages,
 * Echo Keys levels (best stars 1-3) and the Fruit Ninja fruit book (1 = found).
 * Stored in users/{uid}.arcadeStars (economy field). Mirrors frontend
 * games/shared/arcade-store.ts (ARCADE_STAGES, ARCADE_COINS_PER_STAR).
 */
export const ARCADE_STAGES: Readonly<Record<string, number>> = {
  snack: 10,
  tower: 10,
  echo: 10,
  fruit: 12,
  // Typing Quest map areas and monster book (frontend typing-rpg/quest-map.ts)
  qmap: 4,
  qbook: 20,
};

/** Coins for each new star (or each new fruit in the book). */
export const ARCADE_COINS_PER_STAR = 2;
/** Typing Quest area stars pay more (COINS_PER_AREA_STAR). */
const COINS_PER_STAR: Readonly<Record<string, number>> = { qmap: 5 };

/** Book-style keys: found (1) or not. */
const BOOKS = new Set(["fruit", "qbook"]);

/** Typing Quest areas 2-4 open with a lesson group (AREAS[].requires). */
export const ARCADE_REQUIRES: Readonly<Record<string, string>> = {
  "qmap-2": "home-row",
  "qmap-3": "top-row",
  "qmap-4": "bottom-row",
};

/** Highest value a key can hold: book entries are found/not found. */
export function arcadeMax(key: string): number {
  const m = /^([a-z]+)-(\d{1,2})$/.exec(key);
  if (m === null) return 0;
  const count = ARCADE_STAGES[m[1] ?? ""];
  const n = Number(m[2]);
  if (count === undefined || n < 1 || n > count) return 0;
  return BOOKS.has(m[1] ?? "") ? 1 : 3;
}

/** Coins for raising a key from `before` to `stars`. */
export function arcadePayout(
  key: string,
  before: number,
  stars: number,
): number {
  const game = key.split("-")[0] ?? "";
  return (
    Math.max(0, stars - before) *
    (COINS_PER_STAR[game] ?? ARCADE_COINS_PER_STAR)
  );
}
