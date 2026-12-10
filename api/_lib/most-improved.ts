/**
 * "Most improved this week" for a class goal card: typing time this week
 * (Monday to today) against the same days last week, from each student's
 * activityDays (kept 14 days, api/_lib/activity.ts). Mirrors the type in
 * frontend classroom/classroom.ts (ClassCompareEntry.improved).
 */
export type Improved = { name: string; gainMin: number };

type Days = Record<string, { t?: number; l?: number } | null | undefined>;

/** at least this much typing this week to be listed */
const MIN_WEEK_SEC = 5 * 60;
/** and at least this many more minutes than last week */
const MIN_GAIN_MIN = 3;
export const IMPROVED_TOP = 3;

const typingOn = (days: Days | undefined, date: string): number => {
  const d = days?.[date];
  if (d === null || d === undefined || typeof d !== "object") return 0;
  return Math.max(Number(d.t) || 0, Number(d.l) || 0, 0);
};

/** "2025-12-08" -> the same weekday a week earlier */
export const weekBefore = (date: string): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) - 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** Only the first name goes on the class card. */
const firstName = (name: string): string =>
  name.trim().split(/\s+/)[0]?.slice(0, 20) ?? "";

export function mostImproved(
  members: { name?: string; activityDays?: Days }[],
  dates: string[],
): Improved[] {
  return members
    .map((m) => {
      const now = dates.reduce((s, d) => s + typingOn(m.activityDays, d), 0);
      const before = dates.reduce(
        (s, d) => s + typingOn(m.activityDays, weekBefore(d)),
        0,
      );
      return {
        name: firstName(m.name ?? ""),
        now,
        gainMin: Math.floor((now - before) / 60),
      };
    })
    .filter(
      (x) =>
        x.name !== "" && x.now >= MIN_WEEK_SEC && x.gainMin >= MIN_GAIN_MIN,
    )
    .sort((a, b) => b.gainMin - a.gainMin || a.name.localeCompare(b.name))
    .slice(0, IMPROVED_TOP)
    .map(({ name, gainMin }) => ({ name, gainMin }));
}
