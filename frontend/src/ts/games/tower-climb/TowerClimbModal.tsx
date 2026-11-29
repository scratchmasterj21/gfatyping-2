import {
  createEffect,
  createResource,
  createSignal,
  For,
  JSXElement,
  Show,
  untrack,
} from "solid-js";

import { getAuthenticatedUser } from "../../firebase";
import { cn } from "../../utils/cn";
import { ArcadeShop } from "../components/ArcadeShop";
import { DailyClassBoard } from "../components/DailyClassBoard";
import { GameSetupSection } from "../components/GameSetupSection";
import { StageInfo, StagePicker } from "../components/StagePicker";
import {
  dailyDay,
  dailyPlan,
  getDailyWords,
} from "../ghost-hunter/daily-haunting";
import { MiniGameShell } from "../mini/MiniGameShell";
import { claimArcadeStars, useArcade } from "../shared/arcade-store";
import { submitDailyBest } from "../shared/daily-board";
import { useGameLevel } from "../use-game-level";
import {
  CHECKPOINT_EVERY,
  DAILY_TOWER_LEVEL,
  DAILY_TOWER_MAX,
  dailyTowerSeed,
  STAGE_ACCURACY,
  STREAK_FOR_DOUBLE,
  stageGoal,
  stageGoals,
  stageTarget,
  TOWER_DIFFICULTIES,
  TOWER_STAGES,
  TowerDifficulty,
  towerScore,
  towerStage,
  towerStageStars,
  TowerState,
} from "./tower-rules";
import { TowerClimb } from "./TowerClimb";

const STAGES: StageInfo[] = TOWER_STAGES.map((s) => ({
  n: s.n,
  name: s.name,
  goal: `${stageGoal(s)}. ★ goal · ★★ + ${STAGE_ACCURACY}% accuracy · ★★★ + no slides`,
}));

type RunInfo =
  | {
      kind: "stage";
      n: number;
      stars: number;
      goals: { label: string; met: boolean }[];
      coins: number;
    }
  | { kind: "daily"; note: string };

export function TowerClimbModal(props: {
  open: boolean;
  onClose: () => void;
  onResult?: (score: number, wave: number) => void;
  initialMode?: "solo" | "together";
}): JSXElement {
  const arcade = useArcade(() => props.open);
  const lv = useGameLevel(() => props.open);
  const [stage, setStage] = createSignal<number | null>(null);
  const [daily, setDaily] = createSignal(false);
  const [run, setRun] = createSignal<RunInfo | null>(null);
  const [day, setDay] = createSignal(dailyDay());
  createEffect(() => {
    if (props.open) setDay(dailyDay());
  });

  // same list + order for everyone today (plain words, seeded per day)
  const [dailyWords] = createResource(
    () => (props.open && daily() ? day() : false),
    async (d) =>
      getDailyWords({ ...dailyPlan(d), seed: dailyTowerSeed(d) }).catch(
        () => [] as string[],
      ),
  );
  /** Medium for everyone, Hard when Medium is easier than your level. */
  const dailyDifficulty = (): TowerDifficulty => {
    const medium = TOWER_DIFFICULTIES.find(
      (d) => d.label === DAILY_TOWER_LEVEL,
    ) as TowerDifficulty;
    return lv.speedLock(medium) === undefined
      ? medium
      : (TOWER_DIFFICULTIES[2] as TowerDifficulty);
  };

  const onRun = (
    s: TowerState,
    kind: "stage" | "daily",
    n: number,
    seconds: number,
  ): void => {
    if (kind === "daily") {
      const score = Math.min(DAILY_TOWER_MAX, towerScore(s));
      if (getAuthenticatedUser() === null) {
        setRun({
          kind: "daily",
          note: "📅 Sign in to put your class on the board!",
        });
        return;
      }
      if (score <= 0) return;
      setRun({ kind: "daily", note: "📅 Saving your Daily Climb…" });
      void submitDailyBest("dailyTower", day(), score)
        .then((best) =>
          setRun({
            kind: "daily",
            note: best
              ? "📅 New Daily Climb best for your class!"
              : "📅 Score saved - your class has a higher one today.",
          }),
        )
        .catch(() =>
          setRun({ kind: "daily", note: "📅 Couldn't save the score." }),
        );
      return;
    }
    const stageRule = towerStage(n);
    if (stageRule === undefined) return;
    const target = stageTarget(stageRule, seconds);
    const stars = towerStageStars(s, target);
    setRun({ kind: "stage", n, stars, goals: stageGoals(s, target), coins: 0 });
    void claimArcadeStars("tower", n, stars).then((coins) => {
      if (coins <= 0) return;
      setRun((r) => (r?.kind === "stage" ? { ...r, coins } : r));
    });
  };

  return (
    <MiniGameShell
      open={props.open}
      onClose={props.onClose}
      onResult={props.onResult}
      initialMode={props.initialMode}
      raceDurationSec={(d) => d.seconds + 5}
      gameId="tower-climb"
      title="Tappy's Tower Climb"
      difficulties={TOWER_DIFFICULTIES}
      tips={[
        "⌨️ Type the next block's word",
        "⭐ Perfect streak = double jump",
        `🚩 Every ${CHECKPOINT_EVERY}th floor is a checkpoint`,
      ]}
      howToPlay={
        <>
          <p>
            Type the word on the next block to help Tappy climb one floor
            higher.
          </p>
          <p>
            {STREAK_FOR_DOUBLE} perfect words in a row = a double jump! Typos
            crack the block - three cracks and Tappy slides down.
          </p>
          <p>
            🚩 Every {CHECKPOINT_EVERY}th floor is a checkpoint - Tappy never
            slides below it.
          </p>
          <p>
            Stages have a goal floor. Reach it, then keep climbing for a bigger
            score!
          </p>
        </>
      }
      setup={
        <>
          <GameSetupSection title="Climb">
            <button
              type="button"
              class={cn(
                "min-h-11 cursor-pointer justify-self-start rounded-xl px-3 font-kid text-sm font-bold",
                daily() ? "bg-main text-bg" : "bg-sub-alt text-text",
              )}
              onClick={() => {
                setDaily(true);
                setStage(null);
              }}
            >
              📅 Daily Climb
            </button>
            <StagePicker
              game="tower"
              arcade={arcade}
              stages={STAGES}
              selected={daily() ? 0 : stage()}
              onSelect={(n) => {
                setDaily(false);
                setStage(n);
              }}
              freeLabel="Free climb"
            />
            <Show when={daily()}>
              <div class="grid gap-2 rounded-xl bg-sub-alt p-3 font-kid text-sm text-text">
                <div>
                  The same words for the whole school today -{" "}
                  {dailyDifficulty().label} speed. Your best score counts for
                  your class! (Solo only.)
                </div>
                <DailyClassBoard collection="dailyTower" day={day()} />
              </div>
            </Show>
          </GameSetupSection>
          <GameSetupSection title="Tower looks">
            <ArcadeShop
              game="tower"
              arcade={arcade}
              groupDone={lv.groupDone}
              classicName="Candy Tower"
              classicEmoji="🍬"
            />
          </GameSetupSection>
        </>
      }
      resultExtra={
        <Show when={run()} keyed>
          {(r) => (
            <Show
              when={r.kind === "stage" ? r : undefined}
              keyed
              fallback={
                <div class="font-kid text-sm font-bold text-text">
                  {r.kind === "daily" ? r.note : ""}
                </div>
              }
            >
              {(st) => (
                <div class="grid w-full gap-1 rounded-xl bg-sub-alt p-3 font-kid text-sm text-text">
                  <div class="font-bold">
                    Stage {st.n}: {towerStage(st.n)?.name}
                  </div>
                  <For each={st.goals}>
                    {(g) => (
                      <div class={cn(g.met ? "text-text" : "text-sub")}>
                        {g.met ? "✅" : "⬜"} {g.label}
                      </div>
                    )}
                  </For>
                  <Show when={st.coins > 0}>
                    <div class="font-bold text-main">
                      +{st.coins} coins for new stars!
                    </div>
                  </Show>
                </div>
              )}
            </Show>
          )}
        </Show>
      }
      play={(p) => {
        const solo = p.mode === "solo";
        // daily words not loaded yet: play a free climb (nothing submitted)
        const shared =
          solo && untrack(daily) ? (untrack(dailyWords) ?? []) : [];
        const isDaily = shared.length > 0;
        const n = solo && !untrack(daily) ? untrack(stage) : null;
        const difficulty = isDaily ? untrack(dailyDifficulty) : p.difficulty;
        untrack(() => setRun(null));
        return (
          <TowerClimb
            {...p}
            words={shared.length > 0 ? shared : p.words}
            difficulty={difficulty}
            daily={isDaily && shared.length > 0}
            stage={towerStage(n)}
            theme={untrack(() => arcade.look("tower"))}
            onRun={(s) => {
              if (isDaily) onRun(s, "daily", 0, difficulty.seconds);
              else if (n !== null) onRun(s, "stage", n, difficulty.seconds);
            }}
          />
        );
      }}
    />
  );
}
