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
};

/** Coins for each new star (or each new fruit in the book). */
export const ARCADE_COINS_PER_STAR = 2;

/** Highest value a key can hold: fruit book entries are found/not found. */
export function arcadeMax(key: string): number {
  const m = /^([a-z]+)-(\d{1,2})$/.exec(key);
  if (m === null) return 0;
  const count = ARCADE_STAGES[m[1] ?? ""];
  const n = Number(m[2]);
  if (count === undefined || n < 1 || n > count) return 0;
  return m[1] === "fruit" ? 1 : 3;
}
