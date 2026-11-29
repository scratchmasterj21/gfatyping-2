import { createSignal, JSXElement, onMount, Show, untrack } from "solid-js";

import { Fa } from "../../components/common/Fa";
import { ArcadeShop } from "../components/ArcadeShop";
import { GameSetupSection } from "../components/GameSetupSection";
import { StagePicker } from "../components/StagePicker";
import { MiniGameShell } from "../mini/MiniGameShell";
import { claimArcadeStars, useArcade } from "../shared/arcade-store";
import { useGameLevel } from "../use-game-level";
import {
  dayGoalText,
  dayStars,
  MAX_STRIKES,
  RUSH_AFTER,
  SNACK_DAYS,
  SNACK_DIFFICULTIES,
  SnackDay,
  snackDay,
  SnackState,
} from "./snack-rules";
import { SnackShop } from "./SnackShop";

const STAGES = SNACK_DAYS.map((d) => ({
  n: d.n,
  name: d.name,
  goal: dayGoalText(d),
}));

export function SnackShopModal(props: {
  open: boolean;
  onClose: () => void;
  onResult?: (score: number, wave: number) => void;
  initialMode?: "solo" | "together";
}): JSXElement {
  const arcade = useArcade(() => props.open);
  const lv = useGameLevel(() => props.open);
  const [day, setDay] = createSignal<number | null>(null);
  /** last solo day shift, for the result screen */
  const [shift, setShift] = createSignal<{
    day: SnackDay;
    state: SnackState;
  } | null>(null);

  return (
    <MiniGameShell
      open={props.open}
      onClose={props.onClose}
      onResult={props.onResult}
      initialMode={props.initialMode}
      raceDurationSec={(d) => d.seconds + 5}
      gameId="snack-shop"
      title="Snack Shop"
      difficulties={SNACK_DIFFICULTIES}
      tips={[
        "🍔 Type each order exactly",
        "⏰ Before patience runs out",
        "🔥 Streaks = rush hour",
      ]}
      howToPlay={
        <>
          <p>
            Customers line up with orders. Type each order exactly before their
            patience runs out.
          </p>
          <p>
            Serve {RUSH_AFTER} in a row for rush hour (double points). If{" "}
            {MAX_STRIKES} customers leave, the shop closes!
          </p>
          <p>
            Shop days have a goal. VIPs (with a crown) order more and pay x3. In
            busy hour, customers wait less.
          </p>
        </>
      }
      setup={
        <>
          <GameSetupSection title="Shop days">
            <StagePicker
              game="snack"
              arcade={arcade}
              stages={STAGES}
              selected={day()}
              onSelect={setDay}
              freeLabel="Free shift"
            />
          </GameSetupSection>
          <GameSetupSection title="Shop upgrades">
            <ArcadeShop
              game="snack"
              arcade={arcade}
              groupDone={lv.groupDone}
              classicName="Snack Shop"
              classicEmoji="🍩"
            />
          </GameSetupSection>
        </>
      }
      resultExtra={
        <Show when={shift()} keyed>
          {(s) => <DayResult day={s.day} state={s.state} />}
        </Show>
      }
      play={(p) => {
        const solo = p.mode === "solo";
        const d = solo ? snackDay(day()) : undefined;
        setShift(null);
        return (
          <SnackShop
            {...p}
            day={d?.n ?? null}
            perks={arcade.perks("snack")}
            onShift={(state) => {
              if (d !== undefined) setShift({ day: d, state });
            }}
          />
        );
      }}
    />
  );
}

/** Stage line on the result screen; saves the stars once shown. */
function DayResult(props: { day: SnackDay; state: SnackState }): JSXElement {
  const stars = untrack(() => dayStars(props.day, props.state));
  const [coins, setCoins] = createSignal(0);
  onMount(() => {
    if (stars > 0) {
      void claimArcadeStars("snack", props.day.n, stars).then(setCoins);
    }
  });
  return (
    <div class="w-full rounded-xl bg-sub-alt px-3 py-2 text-base text-text">
      <Show
        when={stars > 0}
        fallback={
          <span>
            <Fa icon="fa-flag-checkered" class="mr-1.5 text-sub" />
            {dayGoalText(props.day).split(" · ")[0]} - not yet!
          </span>
        }
      >
        <span class="font-bold">Day {props.day.n}: </span>
        <span class="text-main">{"★".repeat(stars)}</span>
        <span class="text-sub opacity-40">{"★".repeat(3 - stars)}</span>
        <Show when={coins() > 0}>
          <span class="ml-2 font-bold">
            <Fa icon="fa-coins" class="mr-1 text-main" />+{coins()} coins for
            new stars
          </span>
        </Show>
      </Show>
    </div>
  );
}
