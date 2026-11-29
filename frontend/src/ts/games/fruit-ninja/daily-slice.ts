import { seededRng } from "../ghost-hunter/ghost-kinds";
import { getWordListOptions } from "../word-defender/systems/vocab-pool";

/**
 * Daily Slice: the same word list, words and fruit for everyone today.
 * Class bests live in dailyFruit/{day} (api/save-game-result.ts).
 */

const DAILY_WORDS = 40;
/** Word lists the daily rotates through (plain kid words). */
const DAILY_LISTS = [
  "all-keys-1",
  "home-words",
  "all-keys-3",
  "top-words",
  "all-keys-4",
  "bottom-words",
];

export type DailySlicePlan = {
  day: number;
  listId: string;
  label: string;
  group: string;
  seed: number;
};

export function dailySlicePlan(day: number): DailySlicePlan {
  const listId = DAILY_LISTS[day % DAILY_LISTS.length] ?? "home-words";
  const option = getWordListOptions().find((o) => o.id === listId);
  return {
    day,
    listId,
    label: option === undefined ? listId : `${option.group} · ${option.label}`,
    group: option?.group ?? "",
    seed: day * 6151 + 29,
  };
}

/** Today's words, in the same order for everyone. */
export async function getDailySliceWords(
  plan: DailySlicePlan,
): Promise<string[]> {
  const option = getWordListOptions().find((o) => o.id === plan.listId);
  const all = [...new Set(await (option?.getWords() ?? []))].sort();
  const plain = all.filter((w) => /^[a-z]+$/i.test(w));
  const words = plain.length > 0 ? plain : all;
  const rng = seededRng(plan.seed);
  for (let i = words.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [words[i], words[j]] = [words[j] as string, words[i] as string];
  }
  return words.slice(0, DAILY_WORDS);
}
