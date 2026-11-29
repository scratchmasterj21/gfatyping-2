/**
 * Rescue Ship Galaxy Map sectors: the lesson group each needs, and the
 * chest for a sector's first clear / first 3 stars. Mirrors GALAXY and
 * GALAXY_CHEST in frontend/src/ts/games/rescue-ship/ship-rules.ts.
 */
export const SHIP_GALAXY_REQUIRES: Record<string, string> = {
  s1: "home-row",
  s2: "top-row",
  s3: "bottom-row",
  s4: "all-keys",
  s5: "common-words",
  s6: "connected-text",
};

export const SHIP_GALAXY_CHEST = { clear: 15, stars: 10 } as const;

/** Coins for raising a sector from `old` to `stars` stars. */
export function shipGalaxyPayout(old: number, stars: number): number {
  let coins = 0;
  if (old < 1 && stars >= 1) coins += SHIP_GALAXY_CHEST.clear;
  if (old < 3 && stars >= 3) coins += SHIP_GALAXY_CHEST.stars;
  return coins;
}

/** Pet collection rows: every pet in the row rescued at least once. */
export const SHIP_COLLECTION_ROWS: Record<
  string,
  { pets: string[]; coins: number }
> = {
  common: {
    pets: ["bunny", "pup", "kitty", "hamster", "duck", "turtle"],
    coins: 20,
  },
  rare: { pets: ["fox", "jelly", "penguin", "owl", "dragon"], coins: 40 },
};
