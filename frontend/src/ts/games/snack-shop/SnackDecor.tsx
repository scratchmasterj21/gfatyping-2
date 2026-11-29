import { For, JSXElement, Show } from "solid-js";

import { Fa } from "../../components/common/Fa";
import { game } from "./snack-art";
import { SnackPerks } from "./snack-rules";

const NOTES = [
  { x: -14, delay: 0 },
  { x: 10, delay: 0.8 },
  { x: -2, delay: 1.6 },
];

/**
 * Decor bought in the arcade shop. Kept at the sides of the scene (away from
 * the order bubble and typing box) and hidden on small screens.
 */
export function SnackDecor(props: {
  perks: SnackPerks;
  /** counter height, px from the bottom */
  counter: number;
}): JSXElement {
  return (
    <div class="pointer-events-none" aria-hidden="true">
      {/* goldfish bowl on the counter, under the candy shelves */}
      <Show when={props.perks.fishbowl}>
        <div
          class="absolute left-8 hidden sm:block"
          style={{ bottom: `${props.counter}px` }}
        >
          <svg viewBox="0 0 60 50" class="block h-12 w-14">
            <ellipse
              cx="30"
              cy="28"
              rx="26"
              ry="21"
              fill={game("sky")}
              fill-opacity="0.55"
              stroke={game("cloud")}
              stroke-width="3"
            ></ellipse>
            <rect
              x="14"
              y="4"
              width="32"
              height="6"
              rx="3"
              fill={game("cloud")}
            ></rect>
            <path
              d="M8 38 Q30 46 52 38"
              fill="none"
              stroke={game("grass-dark")}
              stroke-width="3"
              stroke-linecap="round"
            ></path>
            <g class="animate-game-bob motion-reduce:animate-none">
              <ellipse
                cx="30"
                cy="26"
                rx="9"
                ry="6"
                fill={game("orange")}
              ></ellipse>
              <path d="M38 26 L46 20 L46 32 Z" fill={game("orange")}></path>
              <circle cx="26" cy="25" r="1.6" fill={game("ink")}></circle>
            </g>
            <circle cx="20" cy="16" r="2" fill={game("cloud")}></circle>
            <circle cx="24" cy="10" r="1.4" fill={game("cloud")}></circle>
          </svg>
        </div>
      </Show>

      {/* big potted plant in front of the counter */}
      <Show when={props.perks.plant}>
        <div class="absolute bottom-0 left-2 hidden md:block">
          <svg viewBox="0 0 80 120" class="block h-28 w-20">
            <g
              class="origin-bottom animate-game-wave motion-reduce:animate-none"
              style={{ "animation-duration": "4s" }}
            >
              <ellipse
                cx="24"
                cy="44"
                rx="12"
                ry="26"
                transform="rotate(-30 24 44)"
                fill={game("grass-dark")}
              ></ellipse>
              <ellipse
                cx="56"
                cy="44"
                rx="12"
                ry="26"
                transform="rotate(30 56 44)"
                fill={game("grass-dark")}
              ></ellipse>
              <ellipse
                cx="40"
                cy="34"
                rx="13"
                ry="30"
                fill={game("grass")}
              ></ellipse>
              <path
                d="M40 12 V70"
                stroke={game("grass-dark")}
                stroke-width="2"
              ></path>
            </g>
            <path d="M16 74 H64 L58 116 H22 Z" fill={game("orange")}></path>
            <rect
              x="12"
              y="70"
              width="56"
              height="10"
              rx="4"
              fill={game("brown-dark")}
            ></rect>
          </svg>
        </div>
      </Show>

      {/* jukebox in front of the counter, with floating notes */}
      <Show when={props.perks.jukebox}>
        <div class="absolute right-3 bottom-0 hidden md:block">
          <For each={NOTES}>
            {(n) => (
              <span
                class="absolute -top-4 left-1/2 block animate-game-float-up text-xl text-game-purple motion-reduce:hidden"
                style={{
                  "margin-left": `${n.x}px`,
                  "animation-delay": `${n.delay}s`,
                  "animation-duration": "2.4s",
                  "animation-iteration-count": "infinite",
                }}
              >
                <Fa icon="fa-music" />
              </span>
            )}
          </For>
          <svg viewBox="0 0 70 110" class="block h-28 w-18">
            <path
              d="M4 40 Q4 4 35 4 Q66 4 66 40 V108 H4 Z"
              fill={game("red")}
            ></path>
            <path
              d="M12 42 Q12 14 35 14 Q58 14 58 42 V56 H12 Z"
              fill={game("yellow")}
            ></path>
            <path
              d="M18 44 Q18 22 35 22 Q52 22 52 44"
              fill="none"
              stroke={game("orange")}
              stroke-width="3"
            ></path>
            <rect
              x="14"
              y="64"
              width="42"
              height="20"
              rx="4"
              fill={game("navy")}
            ></rect>
            <circle cx="24" cy="74" r="3" fill={game("green")}></circle>
            <circle cx="35" cy="74" r="3" fill={game("blue")}></circle>
            <circle cx="46" cy="74" r="3" fill={game("pink")}></circle>
            <rect
              x="10"
              y="92"
              width="50"
              height="8"
              rx="3"
              fill={game("brown-dark")}
            ></rect>
          </svg>
        </div>
      </Show>

      {/* glowing OPEN sign on the back wall */}
      <Show when={props.perks.neon}>
        <div class="absolute top-36 right-4 hidden md:block">
          <div class="rounded-xl border-4 border-game-pink bg-game-night px-3 py-1 shadow-[0_0_14px_var(--color-game-pink)]">
            <span
              class="block animate-game-pulse text-2xl font-bold tracking-widest text-game-pink [text-shadow:0_0_6px_var(--color-game-pink),0_0_14px_var(--color-game-pink)] motion-reduce:animate-none"
              style={{ "animation-duration": "2.4s" }}
            >
              OPEN
            </span>
          </div>
        </div>
      </Show>
    </div>
  );
}
