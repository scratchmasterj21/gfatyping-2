import { JSXElement, Show } from "solid-js";

import { DifficultySegmented } from "./DifficultySegmented";
import { GameSetupSection } from "./GameSetupSection";

/** Solo wins in a row on one word level (Word Bomb, Four in a Row). */
export type SoloStreakValue = { cur: number; best: number; crowns: number };

const OPPONENTS = [
  { label: "Tappy" },
  { label: "Champion Tappy", hint: "👑 tougher" },
];

/** Setup screen: current streak + best, and the Champion Tappy pick. */
export function StreakSetup(props: {
  streak: SoloStreakValue;
  /** wins in a row that open Champion Tappy */
  needed: number;
  champion: boolean;
  onChampion: (on: boolean) => void;
}): JSXElement {
  const ready = (): boolean => props.streak.cur >= props.needed;
  return (
    <GameSetupSection title="Win streak">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-sub-alt px-4 py-3 font-kid text-text">
        <span class="text-lg font-bold">🔥 {props.streak.cur} in a row</span>
        <span class="text-sm text-sub">best {props.streak.best}</span>
        <Show when={props.streak.crowns > 0}>
          <span class="text-sm font-bold text-text">
            👑 ×{props.streak.crowns}
          </span>
        </Show>
      </div>
      <Show
        when={ready()}
        fallback={
          <div class="font-kid text-sm text-sub">
            Win {props.needed} in a row to meet Champion Tappy 👑 (
            {Math.min(props.streak.cur, props.needed)}/{props.needed})
          </div>
        }
      >
        <DifficultySegmented
          options={OPPONENTS}
          selectedLabel={props.champion ? "Champion Tappy" : "Tappy"}
          onSelect={(o) => props.onChampion(o.label !== "Tappy")}
        />
      </Show>
    </GameSetupSection>
  );
}
