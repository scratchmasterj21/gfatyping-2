import { createEffect, createSignal, JSXElement, Show } from "solid-js";

import { Fa } from "../../components/common/Fa";
import { ArcadeShop } from "../components/ArcadeShop";
import { GameSetupSection } from "../components/GameSetupSection";
import { StagePicker } from "../components/StagePicker";
import { MiniGameShell } from "../mini/MiniGameShell";
import {
  claimArcadeStars,
  groupName,
  stageOpen,
  useArcade,
} from "../shared/arcade-store";
import { useGameLevel } from "../use-game-level";
import {
  ECHO_DIFFICULTIES,
  ECHO_LEVELS,
  ECHO_LIVES,
  EchoLevel,
  levelUnlocked,
} from "./echo-rules";
import { EchoKeys } from "./EchoKeys";

export function EchoKeysModal(props: {
  open: boolean;
  onClose: () => void;
  onResult?: (score: number, wave: number) => void;
  initialMode?: "solo" | "together";
}): JSXElement {
  const arcade = useArcade(() => props.open);
  const lv = useGameLevel(() => props.open);
  const [levelN, setLevelN] = createSignal<number | null>(null);
  const [levelResult, setLevelResult] = createSignal<{
    level: EchoLevel;
    stars: number;
    coins: number | null;
  } | null>(null);

  /** levels opened by lessons (staff: all) */
  const openLevels = (): EchoLevel[] =>
    ECHO_LEVELS.filter((l) => levelUnlocked(l, lv.groupDone));
  const nextLock = (): EchoLevel | undefined =>
    ECHO_LEVELS.find((l) => !levelUnlocked(l, lv.groupDone));
  const pickedLevel = (): EchoLevel | null => {
    const n = levelN();
    if (n === null) return null;
    const l = openLevels().find((x) => x.n === n);
    return l !== undefined && stageOpen(arcade, "echo", n) ? l : null;
  };
  // drop a pick that is no longer open
  createEffect(() => {
    if (levelN() !== null && lv.ready() && pickedLevel() === null) {
      setLevelN(null);
    }
  });

  const onLevelDone = (level: EchoLevel, stars: number): void => {
    setLevelResult({ level, stars, coins: null });
    void claimArcadeStars("echo", level.n, stars).then((coins) =>
      setLevelResult((r) => (r?.level === level ? { ...r, coins } : r)),
    );
  };

  return (
    <MiniGameShell
      open={props.open}
      onClose={props.onClose}
      onResult={props.onResult}
      initialMode={props.initialMode}
      gameId="echo-keys"
      title="Echo Keys"
      difficulties={ECHO_DIFFICULTIES}
      usesWordList={false}
      levelWords
      tips={[
        "👀 Watch the keys light up",
        "⌨️ Type them in the same order",
        `❤️ ${ECHO_LIVES} lives`,
      ]}
      howToPlay={
        <>
          <p>
            Watch Tappy light up some keys, then type the same keys in the same
            order.
          </p>
          <p>
            Each pattern is one key longer. Colors show which finger to use. You
            have {ECHO_LIVES} lives.
          </p>
          <p>
            Finger levels practise a few keys. Repeat longer patterns for more
            stars. Clean rounds in a row give bonus points!
          </p>
        </>
      }
      setup={
        <>
          <GameSetupSection title="Finger levels">
            <StagePicker
              game="echo"
              arcade={arcade}
              stages={openLevels().map((l) => ({
                n: l.n,
                name: l.name,
                goal: `Repeat ${l.lengths.join(" / ")} keys for 1 / 2 / 3 stars`,
              }))}
              selected={pickedLevel()?.n ?? null}
              onSelect={setLevelN}
              freeLabel="Free play"
            />
            <Show when={nextLock()?.requires} keyed>
              {(g) => (
                <p class="flex items-center gap-2 text-sm text-sub">
                  <Fa icon="fa-lock" />
                  Finish the {groupName(g)} lessons for more levels.
                </p>
              )}
            </Show>
            <Show when={pickedLevel() !== null}>
              <p class="text-sm text-sub">Levels count in solo games only.</p>
            </Show>
          </GameSetupSection>
          <GameSetupSection title="Key pads">
            <ArcadeShop
              game="echo"
              arcade={arcade}
              groupDone={lv.groupDone}
              classicName="Classic Pads"
              classicEmoji="⌨️"
            />
          </GameSetupSection>
        </>
      }
      resultExtra={
        <Show when={levelResult()} keyed>
          {(r) => (
            <div class="grid gap-1 rounded-xl bg-sub-alt px-3 py-2 text-center font-kid text-text">
              <span class="font-bold">
                Level {r.level.n}: {r.level.name}
              </span>
              <span class="text-2xl text-main">
                {"★".repeat(r.stars)}
                <span class="opacity-30">{"★".repeat(3 - r.stars)}</span>
              </span>
              <Show when={(r.coins ?? 0) > 0}>
                <span class="text-sm">
                  <Fa icon="fa-coins" class="mr-1 text-main" />+{r.coins} coins
                  for new stars
                </span>
              </Show>
            </div>
          )}
        </Show>
      }
      play={(p) => {
        setLevelResult(null);
        // levels only count solo; a match plays everyone on the same keys
        const solo = p.mode === "solo";
        const level = solo ? pickedLevel() : null;
        return (
          <EchoKeys
            {...p}
            level={level}
            look={arcade.look("echo")}
            onLevelDone={(stars) => {
              if (level !== null) onLevelDone(level, stars);
            }}
          />
        );
      }}
    />
  );
}
