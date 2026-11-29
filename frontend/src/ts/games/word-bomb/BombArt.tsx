import { JSXElement, Match, Switch } from "solid-js";

import { cn } from "../../utils/cn";

/** Star points round (cx, cy), outer radius r, inner radius ri. */
function starPoints(cx: number, cy: number, r: number, ri: number): string {
  return Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : ri;
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
}

function Fuse(props: { from: [number, number] }): JSXElement {
  return (
    <path
      d={`M${props.from[0]} ${props.from[1]} q3 -8 12 -9`}
      class="fill-none stroke-game-tan"
      stroke-width="3"
      stroke-linecap="round"
    ></path>
  );
}

function Cap(): JSXElement {
  return (
    <>
      <rect
        x="26"
        y="15"
        width="12"
        height="8"
        rx="2"
        class="fill-game-grey stroke-game-ink"
        stroke-width="2"
      ></rect>
      <Fuse from={[32, 15]} />
    </>
  );
}

function Shine(props: { x?: number; y?: number }): JSXElement {
  return (
    <ellipse
      cx={props.x ?? 24}
      cy={props.y ?? 32}
      rx="5"
      ry="3"
      transform={`rotate(-35 ${props.x ?? 24} ${props.y ?? 32})`}
      class="fill-game-cloud"
      opacity="0.55"
    ></ellipse>
  );
}

/**
 * The Word Bomb bomb in the player's picked look (cosmetic, on their own
 * screen only). Looks: classic, melon, pumpkin, star, rocket.
 */
export function BombArt(props: { look: string; class?: string }): JSXElement {
  return (
    <svg
      viewBox="0 0 64 64"
      class={cn("h-14 w-14 drop-shadow-lg sm:h-16 sm:w-16", props.class)}
      aria-hidden="true"
    >
      <Switch
        fallback={
          <>
            <Cap />
            <circle
              cx="32"
              cy="40"
              r="19"
              class="fill-game-ink stroke-game-night"
              stroke-width="2"
            ></circle>
            <Shine />
          </>
        }
      >
        <Match when={props.look === "melon"}>
          <Cap />
          <circle cx="32" cy="40" r="19" class="fill-game-green"></circle>
          <g class="fill-none stroke-game-grass-dark" stroke-width="3.5">
            <path d="M32 21 C25 30 25 50 32 59"></path>
            <path d="M22 24 C15 33 16 49 22 56"></path>
            <path d="M42 24 C49 33 48 49 42 56"></path>
          </g>
          <circle
            cx="32"
            cy="40"
            r="19"
            class="fill-none stroke-game-grass-dark"
            stroke-width="2"
          ></circle>
          <Shine />
        </Match>
        <Match when={props.look === "pumpkin"}>
          <path
            d="M32 23 q-1 -5 3 -8"
            class="fill-none stroke-game-grass-dark"
            stroke-width="4"
            stroke-linecap="round"
          ></path>
          <Fuse from={[35, 15]} />
          <g class="fill-game-orange stroke-game-brown" stroke-width="2">
            <ellipse cx="20" cy="41" rx="10" ry="16"></ellipse>
            <ellipse cx="44" cy="41" rx="10" ry="16"></ellipse>
            <ellipse cx="32" cy="41" rx="11" ry="17"></ellipse>
          </g>
          <g class="fill-game-ink">
            <path d="M22 37 l4 -6 l4 6 Z"></path>
            <path d="M34 37 l4 -6 l4 6 Z"></path>
            <path d="M23 45 q9 9 18 0 Z"></path>
          </g>
        </Match>
        <Match when={props.look === "star"}>
          <Fuse from={[32, 17]} />
          <polygon
            points={starPoints(32, 40, 23, 11)}
            class="fill-game-yellow stroke-game-gold"
            stroke-width="3"
            stroke-linejoin="round"
          ></polygon>
          <g class="fill-game-ink">
            <circle cx="28" cy="40" r="2"></circle>
            <circle cx="36" cy="40" r="2"></circle>
          </g>
          <circle cx="24.5" cy="44" r="2" class="fill-game-pink"></circle>
          <circle cx="39.5" cy="44" r="2" class="fill-game-pink"></circle>
          <Shine x={27} y={33} />
        </Match>
        <Match when={props.look === "rocket"}>
          <g transform="rotate(20 32 36)">
            <path d="M26 54 q6 10 12 0 Z" class="fill-game-orange"></path>
            <path d="M29 54 q3 6 6 0 Z" class="fill-game-yellow"></path>
            <path
              d="M24 40 l-7 12 l9 -2 Z M40 40 l7 12 l-9 -2 Z"
              class="fill-game-red stroke-game-ink"
              stroke-width="1.5"
              stroke-linejoin="round"
            ></path>
            <path
              d="M32 9 C42 18 43 40 39 54 L25 54 C21 40 22 18 32 9 Z"
              class="fill-game-cream stroke-game-ink"
              stroke-width="2"
            ></path>
            <path
              d="M32 9 C36 13 38 17 39.5 22 L24.5 22 C26 17 28 13 32 9 Z"
              class="fill-game-red"
            ></path>
            <circle
              cx="32"
              cy="34"
              r="6"
              class="fill-game-sky stroke-game-navy"
              stroke-width="2.5"
            ></circle>
          </g>
        </Match>
      </Switch>
    </svg>
  );
}
