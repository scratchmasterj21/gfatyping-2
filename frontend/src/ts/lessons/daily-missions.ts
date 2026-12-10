import { callApi } from "../api-client";
import { invalidateCoinQueries } from "../queries/coins";

/**
 * Today's missions: the 3 daily practice items (your next step, the daily
 * challenge, the weak-key review), each paying on its own. All 3 done pays
 * a bonus once a day and grows the mission streak (server-checked,
 * api/claim-reward type "dailyMissions"; mirrors api/_lib/daily-missions.ts).
 */
export const MISSION_BONUS = 10;
export const MISSION_WEEK_BONUS = 10;

export const missionBonusFor = (streakDays: number): number =>
  MISSION_BONUS +
  (streakDays > 0 && streakDays % 7 === 0 ? MISSION_WEEK_BONUS : 0);

/** The streak shown today: it only counts if yesterday or today was done. */
export function liveMissionStreak(
  s: { days: number; last: string },
  today: string,
  yesterday: string,
): number {
  return s.last === today || s.last === yesterday ? s.days : 0;
}

export type MissionClaim = {
  claimed: boolean;
  coins: number;
  streak: number;
  /** all 3 were done (false: the server saw a mission still open) */
  ready: boolean;
};

export async function claimDailyMissions(): Promise<MissionClaim> {
  const r = await callApi<MissionClaim>("/api/claim-reward", {
    type: "dailyMissions",
  });
  if (r.claimed) invalidateCoinQueries();
  return r;
}
