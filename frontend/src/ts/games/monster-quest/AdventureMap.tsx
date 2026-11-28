import { For, JSXElement, Show } from "solid-js";

import { cn } from "../../utils/cn";
import {
  MAP_CHEST,
  MAP_STAGES,
  MAP_WORLDS,
  MapStage,
  MapWorld,
  stageById,
  stageOpen,
} from "./quest-map";
import { MONSTER_ART } from "./quest-monsters";
import { LANDS } from "./quest-rules";

/** The next stage to play: the first open one without stars, else the last open one. */
export function nextMapStage(
  lessonDone: (id: string) => boolean,
  stars: Record<string, number>,
): MapStage | undefined {
  const open = MAP_STAGES.filter((s) => stageOpen(s, lessonDone));
  return open.find((s) => (stars[s.id] ?? 0) === 0) ?? open[open.length - 1];
}

const starText = (n: number): string => "★".repeat(n) + "☆".repeat(3 - n);

/**
 * Adventure Map: one row of stage bubbles per world (lesson group). Stages
 * open as lessons are finished; the 👑 boss opens when the whole world is.
 */
export function AdventureMap(props: {
  lessonDone: (lessonId: string) => boolean;
  stars: Record<string, number>;
  selected: string | undefined;
  onSelect: (stageId: string) => void;
}): JSXElement {
  const stagesOf = (w: MapWorld): MapStage[] =>
    MAP_STAGES.filter((s) => s.world === w);
  const open = (s: MapStage): boolean => stageOpen(s, props.lessonDone);
  const starsOf = (s: MapStage): number => props.stars[s.id] ?? 0;
  const sumStars = (list: MapStage[]): number => {
    let n = 0;
    for (const s of list) n += props.stars[s.id] ?? 0;
    return n;
  };
  const total = (): number => sumStars(MAP_STAGES);
  const cleared = (): number => MAP_STAGES.filter((s) => starsOf(s) > 0).length;
  /** open worlds, then just the next locked one (the rest are counted) */
  const firstLocked = (): number =>
    MAP_WORLDS.findIndex((w) => !stagesOf(w).some(open));
  const shownWorlds = (): MapWorld[] =>
    firstLocked() < 0 ? MAP_WORLDS : MAP_WORLDS.slice(0, firstLocked() + 1);
  const hiddenWorlds = (): number => MAP_WORLDS.length - shownWorlds().length;
  const picked = (): MapStage | undefined =>
    props.selected === undefined ? undefined : stageById(props.selected);

  return (
    <div class="grid gap-2 font-kid">
      <div class="flex flex-wrap items-center gap-x-3 text-sm text-sub">
        <span>
          🗺️ {cleared()}/{MAP_STAGES.length} stages
        </span>
        <span>
          ⭐ {total()}/{MAP_STAGES.length * 3}
        </span>
        <span class="ml-auto">New stages open as you finish lessons</span>
      </div>
      <div class="grid max-h-80 gap-2 overflow-y-auto pr-1">
        <For each={shownWorlds()}>
          {(w) => {
            const stages = stagesOf(w);
            const worldOpen = (): boolean => stages.some(open);
            const worldStars = (): number => sumStars(stages);
            return (
              <Show
                when={worldOpen()}
                fallback={
                  <div class="flex items-center gap-2 rounded-xl bg-sub-alt/50 px-3 py-2 text-sm text-sub">
                    <span>🔒</span>
                    <span class="text-lg">{LANDS[w.land].emoji}</span>
                    <span class="font-bold">{w.name}</span>
                    <span class="ml-auto">finish your {w.name} lessons</span>
                  </div>
                }
              >
                <div class="grid gap-2 rounded-xl bg-sub-alt p-2">
                  <div class="flex items-center gap-2 text-text">
                    <span class="text-lg">{LANDS[w.land].emoji}</span>
                    <span class="font-bold">{w.name}</span>
                    <span class="text-sm text-sub">· {LANDS[w.land].name}</span>
                    <span class="ml-auto text-sm text-sub">
                      ⭐ {worldStars()}/{stages.length * 3}
                    </span>
                  </div>
                  <div class="flex flex-wrap items-start gap-1.5">
                    <For each={stages}>
                      {(s, i) => (
                        <button
                          type="button"
                          disabled={!open(s)}
                          title={
                            open(s)
                              ? s.name
                              : s.boss !== undefined
                                ? `Finish every ${w.name} lesson`
                                : `Finish the lesson "${s.name}"`
                          }
                          class={cn(
                            "flex w-12 flex-col items-center gap-0.5 rounded-lg py-1",
                            open(s)
                              ? "cursor-pointer hover:bg-bg/60"
                              : "cursor-not-allowed opacity-50",
                            props.selected === s.id && "bg-bg ring-2 ring-main",
                          )}
                          onClick={() => props.onSelect(s.id)}
                        >
                          <span
                            class={cn(
                              "grid h-10 w-10 place-items-center rounded-full border-2 text-base font-bold",
                              !open(s)
                                ? "border-sub/40 bg-bg text-sub"
                                : starsOf(s) > 0
                                  ? "border-main bg-main text-bg"
                                  : "border-main bg-bg text-main",
                            )}
                          >
                            <Show
                              when={open(s)}
                              fallback={<span class="text-xs">🔒</span>}
                            >
                              {s.boss !== undefined ? "👑" : i() + 1}
                            </Show>
                          </span>
                          <span
                            class={cn(
                              "text-[0.65rem] leading-none tracking-tighter",
                              starsOf(s) > 0 ? "text-main" : "text-sub/60",
                            )}
                          >
                            {starText(starsOf(s))}
                          </span>
                        </button>
                      )}
                    </For>
                  </div>
                </div>
              </Show>
            );
          }}
        </For>
        <Show when={hiddenWorlds() > 0}>
          <div class="px-3 text-sm text-sub">
            🔒 +{hiddenWorlds()} more world{hiddenWorlds() === 1 ? "" : "s"} to
            find…
          </div>
        </Show>
      </div>
      <Show when={picked()}>
        {(s) => (
          <div class="flex items-center gap-3 rounded-xl border-2 border-main/40 bg-bg px-3 py-2 text-text">
            <Show
              when={s().boss}
              fallback={
                <span class="text-3xl">{LANDS[s().world.land].emoji}</span>
              }
            >
              {(boss) => (
                <img
                  src={MONSTER_ART[boss()]}
                  alt=""
                  class="h-12 w-12 object-contain [image-rendering:pixelated]"
                />
              )}
            </Show>
            <div class="grid flex-1 gap-0.5">
              <div class="font-bold">
                {s().world.name}: {s().name}
              </div>
              <div class="text-sm text-sub">
                {s().boss !== undefined
                  ? "A fight, a level up, then the boss · words from the whole world"
                  : "One battle · words from this lesson"}
              </div>
            </div>
            <div class="text-right text-sm">
              <Show
                when={starsOf(s()) > 0}
                fallback={
                  <span class="font-bold text-main">
                    🎁 +{s().boss ? MAP_CHEST.bossClear : MAP_CHEST.clear} coins
                  </span>
                }
              >
                <Show
                  when={starsOf(s()) < 3}
                  fallback={<span class="text-sub">★★★ done!</span>}
                >
                  <span class="text-main">
                    ★★★ for +{s().boss ? MAP_CHEST.bossStars : MAP_CHEST.stars}
                  </span>
                </Show>
              </Show>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
