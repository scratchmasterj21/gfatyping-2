import { For, JSXElement, Show } from "solid-js";

import { cn } from "../../utils/cn";

const mix = (a: string, b: string, pct: number): string =>
  `color-mix(in srgb, var(--color-game-${a}) ${pct}%, ${b})`;

/** Block colours per look ("classic" = candy). `ink` = dark floor numbers. */
const THEMES: Record<string, { colors: string[]; ink: boolean }> = {
  classic: {
    colors: ["pink", "yellow", "green", "blue", "purple", "orange"].map(
      (c) => `var(--color-game-${c})`,
    ),
    ink: false,
  },
  ice: {
    colors: [
      "var(--color-game-sky)",
      mix("sky", "white", 45),
      "var(--color-game-mint)",
      mix("blue", "white", 70),
    ],
    ink: true,
  },
  lava: {
    colors: [
      "var(--color-game-red)",
      "var(--color-game-orange)",
      mix("red", "black", 70),
      "var(--color-game-sunset)",
    ],
    ink: false,
  },
  space: {
    colors: [
      "var(--color-game-purple)",
      "var(--color-game-navy)",
      "var(--color-game-dusk)",
      "var(--color-game-night)",
    ],
    ink: false,
  },
  gold: {
    colors: [
      "var(--color-game-gold)",
      "var(--color-game-yellow)",
      mix("gold", "var(--color-game-brown)", 70),
      "var(--color-game-tan)",
    ],
    ink: true,
  },
};

const themeOf = (theme?: string): { colors: string[]; ink: boolean } =>
  THEMES[theme ?? "classic"] ??
  (THEMES["classic"] as { colors: string[]; ink: boolean });

const blockColor = (floor: number, theme?: string): string => {
  const colors = themeOf(theme).colors;
  return (
    colors[(floor - 1 + colors.length * 4) % colors.length] ??
    "var(--color-game-pink)"
  );
};

const CRACK_PATHS = [
  "M30 2 L36 14 L31 22 L38 34",
  "M70 44 L76 30 L70 22 L78 10",
  "M50 2 L46 12 L54 20 L49 30 L56 44",
];

/**
 * A chunky candy keycap block. `cracks` draws crack lines across it; the
 * floor number sits on the face like a key legend.
 */
export function TowerBlock(props: {
  floor: number;
  cracks?: number;
  /** arcade look: classic, ice, lava, space, gold */
  theme?: string;
  /** checkpoint ledge: a thicker gold top */
  checkpoint?: boolean;
  class?: string;
  children?: JSXElement;
}): JSXElement {
  const color = (): string => blockColor(props.floor, props.theme);
  return (
    <div
      class={cn(
        "relative flex h-11 w-44 items-center justify-center rounded-xl xs:w-56 sm:w-64",
        props.class,
      )}
      style={{
        "background-color": color(),
        "box-shadow": `0 6px 0 color-mix(in srgb, ${color()} 62%, black)${props.theme === "lava" ? ", 0 0 14px rgb(255 90 95 / 0.55)" : props.theme === "gold" ? ", 0 0 10px rgb(255 198 26 / 0.5)" : ""}`,
      }}
    >
      <Show when={props.checkpoint === true}>
        <span class="absolute inset-x-0 -top-1.5 h-2.5 rounded-t-xl bg-game-gold"></span>
      </Show>
      <span class="absolute inset-x-3 top-1 h-1.5 rounded-full bg-game-cloud/45"></span>
      <Show
        when={props.children}
        fallback={
          <span
            class={cn(
              "text-lg font-bold",
              themeOf(props.theme).ink
                ? "text-game-ink/70"
                : "text-game-cloud/90 [text-shadow:0_2px_0_rgb(0_0_0/0.18)]",
            )}
          >
            {props.floor}
          </span>
        }
      >
        {props.children}
      </Show>
      <Show when={(props.cracks ?? 0) > 0}>
        <svg
          viewBox="0 0 100 44"
          preserveAspectRatio="none"
          class="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <For each={CRACK_PATHS.slice(0, props.cracks ?? 0)}>
            {(d) => (
              <path
                d={d}
                fill="none"
                stroke="var(--color-game-ink)"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              ></path>
            )}
          </For>
        </svg>
      </Show>
    </div>
  );
}
