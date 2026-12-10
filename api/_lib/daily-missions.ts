/**
 * Today's missions: the 3 daily practice items (your next step, the daily
 * challenge, the weak-key review). Each already pays on its own and marks
 * practiceRewardDates.{category}; finishing all 3 pays this bonus once a
 * Japan day and grows the mission streak. Mirrors frontend
 * lessons/daily-missions.ts.
 */
export const MISSION_CATEGORIES = [
  "recommendation",
  "dailyChallenge",
  "adaptive",
] as const;
export const MISSION_BONUS = 10;
/** extra coins on every 7th day in a row */
export const MISSION_WEEK_BONUS = 10;

export type MissionStreak = { days: number; last: string };

/** The streak after finishing today's missions. */
export function nextMissionStreak(
  old: MissionStreak | undefined,
  today: string,
  yesterday: string,
): MissionStreak {
  if (old?.last === today) return old;
  return { days: old?.last === yesterday ? old.days + 1 : 1, last: today };
}

export const missionBonusFor = (streakDays: number): number =>
  MISSION_BONUS +
  (streakDays > 0 && streakDays % 7 === 0 ? MISSION_WEEK_BONUS : 0);
