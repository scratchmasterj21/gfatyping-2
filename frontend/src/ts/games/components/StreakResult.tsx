import { JSXElement, Show } from "solid-js";

import type { SoloStreakValue } from "./StreakSetup";

/** What happened to the streak in the match that just ended. */
export type StreakOutcome = {
  streak: SoloStreakValue;
  /** streak before this match */
  before: number;
  won: boolean;
  /** a tie (keeps the streak) */
  draw?: boolean;
  champion: boolean;
  /** badge for a 3, 6, 9... streak */
  title?: string;
};

/** Result card: streak line, badge title, crown, and the champion offer. */
export function StreakResult(props: {
  outcome: StreakOutcome;
  /** show "Challenge Champion Tappy" */
  canChallenge: boolean;
  onChallenge: () => void;
}): JSXElement {
  const o = (): StreakOutcome => props.outcome;
  const line = (): string => {
    const r = o();
    if (r.champion) {
      return r.won
        ? "You beat Champion Tappy!"
        : "Champion Tappy wins this time. Your streak is safe!";
    }
    if (r.draw === true) return `A tie keeps your streak: ${r.streak.cur} 🔥`;
    if (r.won) {
      return r.streak.cur === 1
        ? "1 win in a row! 🔥 Keep going!"
        : `${r.streak.cur} wins in a row! 🔥`;
    }
    return r.before > 0
      ? `Your ${r.before}-win streak ended. Best: ${r.streak.best} 🔥`
      : `Best streak: ${r.streak.best} 🔥`;
  };
  return (
    <div class="grid w-full justify-items-center gap-2">
      <Show when={o().champion && o().won}>
        <div class="animate-game-pop text-6xl motion-reduce:animate-none">
          👑
        </div>
      </Show>
      <div class="text-base font-bold text-text">{line()}</div>
      <Show when={o().title}>
        {(t) => (
          <div class="animate-game-pop rounded-full bg-game-yellow px-4 py-1 text-sm font-bold text-game-ink shadow-[0_3px_0_rgb(0_0_0/0.2)] motion-reduce:animate-none">
            🏅 {t()}
          </div>
        )}
      </Show>
      <Show when={props.canChallenge}>
        <button
          type="button"
          class="press-3d min-h-12 rounded-xl bg-game-purple px-4 text-base font-bold text-game-cream"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => props.onChallenge()}
        >
          👑 Challenge Champion Tappy
        </button>
      </Show>
    </div>
  );
}
