import { For, JSXElement, Show } from "solid-js";

import { Fa } from "../../components/common/Fa";
import { cn } from "../../utils/cn";
import { Arcade, ArcadeGame, stageOpen } from "../shared/arcade-store";

export type StageInfo = {
  /** 1-based */
  n: number;
  name: string;
  /** one short line, e.g. "Reach floor 12" */
  goal: string;
};

/**
 * Row of stage buttons with best stars. A stage opens once the one before
 * it has a star. `null` = free play (no stage goal).
 */
export function StagePicker(props: {
  game: ArcadeGame;
  arcade: Arcade;
  stages: StageInfo[];
  selected: number | null;
  onSelect: (n: number | null) => void;
  /** label of the no-stage button */
  freeLabel?: string;
}): JSXElement {
  return (
    <div class="grid gap-2 font-kid">
      <div class="flex flex-wrap gap-1.5">
        <button
          type="button"
          class={cn(
            "min-h-11 cursor-pointer rounded-xl px-3 text-sm font-bold",
            props.selected === null
              ? "bg-main text-bg"
              : "bg-sub-alt text-text",
          )}
          onClick={() => props.onSelect(null)}
        >
          {props.freeLabel ?? "Free play"}
        </button>
        <For each={props.stages}>
          {(s) => {
            const open = (): boolean =>
              stageOpen(props.arcade, props.game, s.n);
            const stars = (): number => props.arcade.stars(props.game, s.n);
            return (
              <button
                type="button"
                disabled={!open()}
                title={open() ? s.goal : "Get a star on the stage before"}
                class={cn(
                  "grid min-h-11 w-12 cursor-pointer place-items-center rounded-xl text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50",
                  props.selected === s.n
                    ? "bg-main text-bg"
                    : "bg-sub-alt text-text",
                )}
                onClick={() => props.onSelect(s.n)}
              >
                <Show when={open()} fallback={<Fa icon="fa-lock" />}>
                  <span>{s.n}</span>
                  <span class="text-[0.6rem] leading-none">
                    {"★".repeat(stars())}
                    <span class="opacity-30">{"★".repeat(3 - stars())}</span>
                  </span>
                </Show>
              </button>
            );
          }}
        </For>
      </div>
      <Show when={props.stages.find((s) => s.n === props.selected)} keyed>
        {(s) => (
          <div class="rounded-xl bg-sub-alt px-3 py-2 text-sm text-text">
            <span class="font-bold">
              {s.n}. {s.name}
            </span>{" "}
            <span class="text-sub">- {s.goal}</span>
          </div>
        )}
      </Show>
    </div>
  );
}
