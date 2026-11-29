import { getAuthenticatedUser } from "../../firebase";
import { FourStreak, NO_STREAK } from "./four-rules";

/** Solo win streaks per word level, on this device only (no coins). */
const who = (): string => getAuthenticatedUser()?.uid ?? "guest";
const key = (): string => `four-streaks:${who()}`;

export function loadFourStreaks(): Record<string, FourStreak> {
  try {
    const raw = localStorage.getItem(key());
    if (raw === null) return {};
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, FourStreak>)
      : {};
  } catch {
    return {};
  }
}

export const fourStreakFor = (
  all: Record<string, FourStreak>,
  label: string,
): FourStreak => ({ ...NO_STREAK, ...all[label] });

export function saveFourStreak(
  label: string,
  s: FourStreak,
): Record<string, FourStreak> {
  const all = { ...loadFourStreaks(), [label]: s };
  try {
    localStorage.setItem(key(), JSON.stringify(all));
  } catch {
    // not important
  }
  return all;
}
