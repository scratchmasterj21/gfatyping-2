import { For, JSXElement, Show } from "solid-js";

import {
  MISSION_WEEK_BONUS,
  missionBonusFor,
} from "../../../lessons/daily-missions";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";

export type Mission = {
  id: string;
  emoji: string;
  title: string;
  detail: string;
  done: boolean;
  onStart: () => void;
};

/**
 * Today's missions on the Learn tab: the 3 daily practice items in one
 * checklist, with the all-done bonus and the mission streak.
 */
export function DailyMissions(props: {
  missions: Mission[];
  /** missions in a row (counting today once paid) */
  streak: number;
  /** today's bonus already paid */
  bonusPaid: boolean;
  loading: boolean;
}): JSXElement {
  const done = (): number => props.missions.filter((m) => m.done).length;
  const all = (): boolean => done() === props.missions.length;
  // the bonus they would get today (streak + 1 if not paid yet)
  const nextBonus = (): number =>
    missionBonusFor(props.bonusPaid ? props.streak : props.streak + 1);

  return (
    <section
      class={cn(
        "grid gap-3 rounded-2xl p-4 font-kid sm:p-5",
        all() ? "bg-main/15 ring-4 ring-main" : "bg-sub-alt",
      )}
      aria-labelledby="missions-title"
      data-ui-element="dailyMissions"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="missions-title" class="text-2xl font-bold text-text">
          {all() ? "🎉 Missions complete!" : "🎯 Today's missions"}
        </h2>
        <div class="flex items-center gap-2">
          <Show when={props.streak > 0}>
            <span class="rounded-full bg-bg px-3 py-1 text-sm font-bold text-main">
              🔥 {props.streak} {props.streak === 1 ? "day" : "days"}
            </span>
          </Show>
          <span class="rounded-full bg-bg px-3 py-1 text-sm font-bold text-text">
            {done()}/{props.missions.length}
          </span>
        </div>
      </div>

      <ol class="grid gap-2">
        <For each={props.missions}>
          {(m, i) => (
            <li>
              <button
                type="button"
                class={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors disabled:cursor-default",
                  m.done ? "bg-bg/60" : "bg-bg hover:bg-main hover:text-bg",
                )}
                disabled={m.done || props.loading}
                onClick={() => m.onStart()}
              >
                <span
                  class={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full text-lg font-bold",
                    m.done ? "bg-main text-bg" : "bg-sub-alt text-text",
                  )}
                  aria-hidden="true"
                >
                  <Show when={m.done} fallback={i() + 1}>
                    <Fa icon="fa-check" />
                  </Show>
                </span>
                <span class="grid min-w-0 flex-1">
                  <span
                    class={cn(
                      "truncate text-lg font-bold",
                      m.done ? "text-sub line-through" : "",
                    )}
                  >
                    {m.emoji} {m.title}
                  </span>
                  <span class="truncate text-sm opacity-80">{m.detail}</span>
                </span>
                <Show when={!m.done}>
                  <Fa icon="fa-chevron-right" class="opacity-60" />
                </Show>
              </button>
            </li>
          )}
        </For>
      </ol>

      <div class="text-sm text-sub">
        <Show
          when={props.bonusPaid}
          fallback={
            <>
              Finish all 3 for a <b class="text-main">+{nextBonus()} coin</b>{" "}
              bonus and keep your 🔥 streak going! Every 7th day in a row: +
              {MISSION_WEEK_BONUS} extra.
            </>
          }
        >
          ✓ Bonus collected today. Come back tomorrow to keep your streak!
        </Show>
      </div>
    </section>
  );
}
