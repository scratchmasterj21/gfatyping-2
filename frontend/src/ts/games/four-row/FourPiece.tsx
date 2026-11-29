import { For, JSXElement, Match, Show, Switch } from "solid-js";

import { cn } from "../../utils/cn";

/** Board colours per look (cosmetic, on my screen only). */
export const FOUR_BOARD: Record<string, { board: string; hole: string }> = {
  classic: { board: "bg-game-blue", hole: "bg-game-night/80" },
  candy: { board: "bg-game-pink", hole: "bg-game-ink/70" },
  ocean: { board: "bg-game-navy", hole: "bg-game-night/80" },
  space: { board: "bg-game-night", hole: "bg-game-ink" },
};
export const fourBoard = (look: string): { board: string; hole: string } =>
  FOUR_BOARD[look] ??
  (FOUR_BOARD["classic"] as { board: string; hole: string });

const fill = (disc: string): string =>
  disc === "r" ? "fill-game-red" : "fill-game-yellow";

/** Tiny stars sprinkled on the Space board (x%, y%). */
export const SPACE_STARS: [number, number][] = [
  [8, 6],
  [27, 3],
  [52, 5],
  [71, 2],
  [93, 7],
  [3, 48],
  [97, 52],
  [15, 97],
  [62, 98],
  [86, 96],
];

/** Peppermint wedges for the Candy look. */
const WEDGES = [0, 90, 180, 270];
/** Ridge lines for the Ocean shell. */
const RIDGES = [-60, -30, 0, 30, 60];

/**
 * One piece in the picked look: classic disc, candy peppermint, ocean
 * shell, space planet. Red and yellow stay so both players can tell them
 * apart.
 */
export function FourPiece(props: { look: string; disc: string }): JSXElement {
  return (
    <Switch
      fallback={
        <span
          class={cn(
            "absolute inset-0 rounded-full shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)]",
            props.disc === "r" ? "bg-game-red" : "bg-game-yellow",
          )}
        ></span>
      }
    >
      <Match when={props.look === "candy"}>
        <svg viewBox="0 0 100 100" class="absolute inset-0 h-full w-full">
          <circle cx="50" cy="50" r="48" class={fill(props.disc)}></circle>
          <For each={WEDGES}>
            {(deg) => (
              <path
                d="M50 50 L50 6 A44 44 0 0 1 81 19 Z"
                transform={`rotate(${deg} 50 50)`}
                class="fill-game-cream"
                opacity="0.9"
              ></path>
            )}
          </For>
          <circle cx="50" cy="50" r="9" class="fill-game-cream"></circle>
          <circle
            cx="50"
            cy="50"
            r="46"
            class="fill-none stroke-game-cream"
            stroke-width="4"
          ></circle>
        </svg>
      </Match>
      <Match when={props.look === "ocean"}>
        <svg viewBox="0 0 100 100" class="absolute inset-0 h-full w-full">
          <path
            d="M50 92 L10 46 A42 42 0 0 1 90 46 Z"
            class={fill(props.disc)}
            stroke-linejoin="round"
          ></path>
          <For each={RIDGES}>
            {(deg) => (
              <line
                x1="50"
                y1="90"
                x2="50"
                y2="12"
                transform={`rotate(${deg} 50 90)`}
                class="stroke-game-ink"
                stroke-width="3"
                opacity="0.25"
              ></line>
            )}
          </For>
          <rect
            x="38"
            y="82"
            width="24"
            height="12"
            rx="5"
            class={fill(props.disc)}
          ></rect>
          <ellipse
            cx="36"
            cy="28"
            rx="8"
            ry="4"
            class="fill-game-cloud"
            opacity="0.5"
          ></ellipse>
        </svg>
      </Match>
      <Match when={props.look === "space"}>
        <svg viewBox="0 0 100 100" class="absolute inset-0 h-full w-full">
          <circle cx="50" cy="50" r="34" class={fill(props.disc)}></circle>
          <Show
            when={props.disc === "r"}
            fallback={
              <path
                d="M6 62 C20 40 80 30 94 38 C98 42 92 46 84 48"
                class="fill-none stroke-game-cream"
                stroke-width="6"
                stroke-linecap="round"
              ></path>
            }
          >
            <g class="fill-game-ink" opacity="0.2">
              <circle cx="38" cy="40" r="7"></circle>
              <circle cx="62" cy="58" r="9"></circle>
              <circle cx="58" cy="32" r="4"></circle>
            </g>
          </Show>
          <ellipse
            cx="38"
            cy="32"
            rx="7"
            ry="4"
            class="fill-game-cloud"
            opacity="0.5"
          ></ellipse>
        </svg>
      </Match>
    </Switch>
  );
}
