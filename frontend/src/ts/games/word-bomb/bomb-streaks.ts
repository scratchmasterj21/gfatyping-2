import { getAuthenticatedUser } from "../../firebase";
import { BombStreak, NO_STREAK } from "./bomb-rules";

/** Solo win streaks per word level, on this device only (no coins). */
const who = (): string => getAuthenticatedUser()?.uid ?? "guest";
const key = (): string => `bomb-streaks:${who()}`;

export function loadBombStreaks(): Record<string, BombStreak> {
  try {
    const raw = localStorage.getItem(key());
    if (raw === null) return {};
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, BombStreak>)
      : {};
  } catch {
    return {};
  }
}

export const bombStreakFor = (
  all: Record<string, BombStreak>,
  label: string,
): BombStreak => ({ ...NO_STREAK, ...all[label] });

export function saveBombStreak(
  label: string,
  s: BombStreak,
): Record<string, BombStreak> {
  const all = { ...loadBombStreaks(), [label]: s };
  try {
    localStorage.setItem(key(), JSON.stringify(all));
  } catch {
    // not important
  }
  return all;
}
