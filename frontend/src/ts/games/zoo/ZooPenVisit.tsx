import { createSignal, For, JSXElement, lazy, Show, Suspense } from "solid-js";

import { Fa } from "../../components/common/Fa";
import { cn } from "../../utils/cn";
import { sfx } from "../mini/mini-sounds";
import { ZOO_INFO, ZooSpecies } from "./zoo-animals";
import { favouriteFoods, HABITAT_INFO, moodLine, ZOO_FACTS } from "./zoo-home";
import { ZooAnimal } from "./ZooAnimal";
import { ZooAnimalLook } from "./ZooMap";
import { hasWebGL } from "./ZooMap3D";

const ZooHome3D = lazy(async () => import("./three/ZooHome3D"));

const GROUND_2D = {
  grass: "bg-game-grass",
  farm: "bg-game-tan",
  jungle: "bg-game-frog",
  savanna: "bg-game-tan",
  ice: "bg-game-cloud",
} as const;
const SKY_2D = {
  grass: "bg-game-sky",
  farm: "bg-game-sky",
  jungle: "bg-game-mint",
  savanna: "bg-game-sunset",
  ice: "bg-game-sky",
} as const;

/**
 * Visiting one pen: the animal close up in a bigger home made for its
 * habitat, with its name, favourite foods, how it's doing and a fun fact.
 * Arrows hop to the next / previous pen.
 */
export function ZooPenVisit(props: {
  species: ZooSpecies;
  /** every animal in this zoo (for next / previous) */
  animals: ZooSpecies[];
  look: (species: ZooSpecies) => ZooAnimalLook;
  onPick: (species: ZooSpecies) => void;
  onClose: () => void;
}): JSXElement {
  const info = (): (typeof ZOO_INFO)[ZooSpecies] => ZOO_INFO[props.species];
  const home = (): (typeof HABITAT_INFO)["grass"] =>
    HABITAT_INFO[info().habitat];
  let pet3d: (() => void) | undefined;
  const [hop2d, setHop2d] = createSignal(false);
  const [hearts, setHearts] = createSignal(0);

  const pet = (): void => {
    setHearts((h) => h + 1);
    if (pet3d !== undefined) {
      pet3d();
      return;
    }
    sfx.pop();
    setHop2d(true);
    setTimeout(() => setHop2d(false), 1300);
  };
  const step = (by: number): void => {
    const list = props.animals;
    const i = list.indexOf(props.species);
    const next = list[(i + by + list.length) % list.length];
    if (next !== undefined && next !== props.species) props.onPick(next);
  };

  const flat2d = (): JSXElement => (
    <div class={cn("absolute inset-0", SKY_2D[info().habitat])}>
      <div
        class={cn(
          "absolute inset-x-0 bottom-0 h-[45%]",
          GROUND_2D[info().habitat],
        )}
      ></div>
      <div class="absolute inset-x-0 bottom-[12%] flex h-[60%] justify-center">
        <ZooAnimal
          species={props.species}
          mood={props.look(props.species).mood}
          action={hop2d() ? "cheer" : props.look(props.species).action}
          dirty={props.look(props.species).dirty}
          class="h-full w-auto"
        />
      </div>
      <div class="absolute top-3 right-4 text-5xl" aria-hidden="true">
        {home().emoji}
      </div>
    </div>
  );

  return (
    <div class="grid gap-3 font-kid">
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-sub-alt px-4 font-bold text-text hover:bg-text hover:text-bg"
          onClick={() => props.onClose()}
        >
          <Fa icon="fa-arrow-left" /> Back to the zoo
        </button>
        <div class="flex-1"></div>
        <Show when={props.animals.length > 1}>
          <button
            type="button"
            class="grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-sub-alt text-text hover:bg-text hover:text-bg"
            aria-label="Previous pen"
            onClick={() => step(-1)}
          >
            <Fa icon="fa-chevron-left" />
          </button>
          <button
            type="button"
            class="grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-sub-alt text-text hover:bg-text hover:text-bg"
            aria-label="Next pen"
            onClick={() => step(1)}
          >
            <Fa icon="fa-chevron-right" />
          </button>
        </Show>
      </div>

      {/* the home, keyed so each animal gets a fresh scene */}
      <div class="relative aspect-[16/10] w-full overflow-hidden rounded-double bg-game-sky">
        <For each={[props.species]}>
          {(s) => (
            <Show when={hasWebGL()} fallback={flat2d()}>
              <Suspense fallback={flat2d()}>
                <ZooHome3D
                  species={s}
                  look={() => props.look(s)}
                  onReady={(api) => (pet3d = api.pet)}
                />
              </Suspense>
            </Show>
          )}
        </For>
        <div class="pointer-events-none absolute top-3 left-3 rounded-full bg-game-cream/95 px-3 py-1 text-sm font-bold text-game-ink shadow">
          {home().emoji} {info().name}&apos;s {home().name} home
        </div>
        <Show when={hasWebGL()}>
          <div class="pointer-events-none absolute right-3 bottom-3 rounded-full bg-game-ink/50 px-3 py-1 text-xs text-game-cream">
            drag to look around · tap to pet
          </div>
        </Show>
      </div>

      <div class="grid gap-3 rounded-double bg-sub-alt p-4 sm:grid-cols-[1fr_auto]">
        <div class="grid gap-1.5 text-text">
          <div class="text-2xl font-bold">{info().name}</div>
          <div>
            Your {info().name.toLowerCase()}{" "}
            {moodLine(props.look(props.species))}
          </div>
          <div class="text-sm text-sub">
            🍽️ Loves {favouriteFoods(props.species).join(", ")}
          </div>
          <div class="text-sm text-sub">💡 {ZOO_FACTS[props.species]}</div>
        </div>
        <button
          type="button"
          class="press-3d flex min-h-14 cursor-pointer items-center justify-center gap-2 self-center rounded-double bg-game-pink px-6 text-lg font-bold text-game-ink [--press-color:rgb(43_33_64/0.35)]"
          onClick={pet}
        >
          <Fa icon="fa-heart" /> Pet
          <Show when={hearts() > 0}>
            <span class="text-sm">×{hearts()}</span>
          </Show>
        </button>
      </div>
    </div>
  );
}
