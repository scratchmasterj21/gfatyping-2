import { useQuery } from "@tanstack/solid-query";
import { For, JSXElement, Show } from "solid-js";

import { getAuthenticatedUser } from "../../firebase";
import { getSnapshot } from "../../states/snapshot";
import { cn } from "../../utils/cn";
import { BOSS_RUSH_CHEST } from "./quest-heroes";
import { MONSTER_ART } from "./quest-monsters";
import {
  LANDS,
  MONSTER_INFO,
  rushPlan,
  TWISTS,
  weeklyPlan,
} from "./quest-rules";
import {
  ClassBoardId,
  formatQuestTime,
  getWeeklyBoard,
} from "./weekly-quest-db";

export type QuestKind = "free" | "weekly" | "map" | "rush";

const KINDS: { kind: QuestKind; label: string }[] = [
  { kind: "free", label: "⚔️ Quest" },
  { kind: "weekly", label: "🗓️ Weekly" },
  { kind: "map", label: "🗺️ Map" },
  { kind: "rush", label: "👑 Boss Rush" },
];

/** Quest choices: free / weekly (+ fastest classes) / map / Boss Rush. */
export function WeeklyQuestCard(props: {
  week: number;
  kind: QuestKind;
  onSelect: (kind: QuestKind) => void;
  /** the map and Boss Rush are solo only */
  soloOnlyOff?: boolean;
  /** Boss Rush opens after All Keys */
  rushOpen: boolean;
  rushCleared: boolean;
}): JSXElement {
  const plan = (): ReturnType<typeof weeklyPlan> => weeklyPlan(props.week);
  const rush = (): ReturnType<typeof rushPlan> => rushPlan(props.week);
  const twist = (): (typeof TWISTS)[keyof typeof TWISTS] =>
    TWISTS[plan().twist];
  const off = (k: QuestKind): string | undefined =>
    (k === "map" || k === "rush") && props.soloOnlyOff === true
      ? "This one is for solo play"
      : undefined;

  return (
    <div class="grid gap-2">
      <div class="grid grid-cols-2 gap-2">
        <For each={KINDS}>
          {(o) => (
            <button
              type="button"
              disabled={off(o.kind) !== undefined}
              title={off(o.kind)}
              class={cn(
                "press-3d cursor-pointer rounded-xl p-2 font-kid text-base font-bold disabled:cursor-not-allowed disabled:opacity-50",
                props.kind === o.kind
                  ? "bg-main text-bg"
                  : "bg-sub-alt text-text hover:bg-text hover:text-bg",
              )}
              onClick={() => props.onSelect(o.kind)}
            >
              {o.label}
            </button>
          )}
        </For>
      </div>
      <Show when={props.kind === "weekly"}>
        <div class="grid gap-2 rounded-xl bg-sub-alt p-3 font-kid text-text">
          <div class="flex items-center gap-3">
            <img
              src={MONSTER_ART[plan().boss]}
              alt=""
              class="h-14 w-14 object-contain [image-rendering:pixelated]"
            />
            <div class="grid flex-1 gap-0.5">
              <div class="font-bold">
                {LANDS[plan().land].emoji} {LANDS[plan().land].name} · 👑{" "}
                {MONSTER_INFO[plan().boss].name}
              </div>
              <div class="text-sm">
                {twist().emoji} <span class="font-bold">{twist().name}</span>:{" "}
                {twist().tip}
              </div>
              <div class="text-xs text-sub">
                Same quest for everyone this week · Medium words · fastest clear
                wins for your class
              </div>
            </div>
          </div>
          <ClassBoard id="weeklyQuest" week={props.week} />
        </div>
      </Show>
      <Show when={props.kind === "rush"}>
        <div class="grid gap-2 rounded-xl bg-sub-alt p-3 font-kid text-text">
          <div class="flex flex-wrap items-end justify-around gap-2">
            <For each={rush().fights}>
              {(f, i) => (
                <div class="flex flex-col items-center text-center text-xs">
                  <img
                    src={MONSTER_ART[f.boss]}
                    alt=""
                    class="h-12 w-12 object-contain [image-rendering:pixelated]"
                  />
                  <span class="font-bold">
                    {i() + 1}. {MONSTER_INFO[f.boss].name}
                  </span>
                  <span class="text-sub">{LANDS[f.land].emoji}</span>
                </div>
              )}
            </For>
          </div>
          <div class="text-xs text-sub">
            {rush().fights.length} bosses in a row · health carries over · Hard
            words · same bosses for everyone this week
          </div>
          <Show
            when={props.rushOpen}
            fallback={
              <div class="rounded-lg bg-bg px-3 py-2 text-sm font-bold">
                🔒 Finish your All Keys lessons to unlock Boss Rush
              </div>
            }
          >
            <div class="rounded-lg bg-bg px-3 py-2 text-sm font-bold">
              {props.rushCleared
                ? "🏆 Boss Slayer! Race your class for the fastest time."
                : `🎁 First clear: +${BOSS_RUSH_CHEST} coins and the 🏆 Boss Slayer title`}
            </div>
          </Show>
          <ClassBoard id="bossRush" week={props.week} />
        </div>
      </Show>
    </div>
  );
}

/** This week's fastest classes. */
function ClassBoard(props: { id: ClassBoardId; week: number }): JSXElement {
  const board = useQuery(() => ({
    queryKey: [props.id, props.week],
    queryFn: async () => getWeeklyBoard(props.week, props.id),
    staleTime: 5 * 60 * 1000,
    enabled: getAuthenticatedUser() !== null,
  }));
  const myClass = (): string | undefined => getSnapshot()?.classId;
  return (
    <>
      <div class="text-sm font-bold text-sub">⏱️ Fastest classes</div>
      <Show
        when={(board.data ?? []).length > 0}
        fallback={
          <div class="text-sm text-sub">
            {board.isLoading
              ? "Loading…"
              : "No class has cleared it yet - be the first!"}
          </div>
        }
      >
        <div class="grid gap-1">
          <For each={(board.data ?? []).slice(0, 6)}>
            {(row, i) => (
              <div
                class={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1 text-sm",
                  row.classId === myClass() ? "bg-main text-bg" : "bg-bg",
                )}
              >
                <span class="w-6 font-bold">
                  {["🥇", "🥈", "🥉"][i()] ?? `${i() + 1}.`}
                </span>
                <span class="font-bold">{row.classId}</span>
                <span class="flex-1 truncate opacity-80">{row.name}</span>
                <span class="font-mono font-bold tabular-nums">
                  {formatQuestTime(row.ms)}
                </span>
              </div>
            )}
          </For>
        </div>
      </Show>
    </>
  );
}
