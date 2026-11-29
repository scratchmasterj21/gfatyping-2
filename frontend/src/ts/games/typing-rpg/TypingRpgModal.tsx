import type Phaser from "phaser";

import {
  createEffect,
  createMemo,
  createSignal,
  For,
  JSXElement,
  onCleanup,
  Show,
} from "solid-js";

import { Button } from "../../components/common/Button";
import { Fa } from "../../components/common/Fa";
import { Mascot } from "../../components/common/Mascot";
import { UserAvatar } from "../../components/common/UserAvatar";
import { getAuthenticatedUser } from "../../firebase";
import { realWords } from "../../lessons/lessons-data";
import { showErrorNotification } from "../../states/notifications";
import { cn } from "../../utils/cn";
import { GameHowTo } from "../components/GameHowTo";
import { GameModalFrame } from "../components/GameModalFrame";
import { GameModalHeader } from "../components/GameModalHeader";
import { GamePickLayout } from "../components/GamePickLayout";
import { GameSetupMore } from "../components/GameSetupMore";
import { GameSetupPrimaryAction } from "../components/GameSetupPrimaryAction";
import { GameSetupSection } from "../components/GameSetupSection";
import { Confetti } from "../mini/Confetti";
import { StarRating } from "../mini/StarRating";
import { claimArcadeStars, useArcade } from "../shared/arcade-store";
import { useGameLevel } from "../use-game-level";
import { monsterSrc, monsterSvg } from "./art";
import {
  gainXp,
  LEVEL_UP_HEAL,
  SPELL_GROUP,
  SPELL_IDS,
  START_POTIONS,
} from "./battle-engine";
import { BattleEnd, BattleScreen, Encounter } from "./BattleScreen";
import {
  playerMaxHp,
  turnSecondsForWave,
  type QuestMode,
} from "./endless-rules";
import { createTypingRpgGame } from "./game-config";
import {
  AREAS,
  areaOpen,
  areaStars,
  BOOK,
  BOOK_COINS,
  bookIdFor,
  COINS_PER_AREA_STAR,
} from "./quest-map";
import { questStars } from "./quest-stars";
import { prepareRpgWords } from "./rpg-words";
import {
  claimTypingQuestReward,
  getTypingQuestStatus,
  startTypingQuestRun,
  TypingQuestReward,
} from "./typing-rpg-reward";
import { appearanceForWave, type MonsterKind } from "./wave-appearance";

type Battle = {
  wave: number;
  name: string;
  kind: MonsterKind;
  word: string;
  hp: number;
  maxHp: number;
  playerHp: number;
  stage: "typing" | "enemy";
  ready: boolean;
  seconds: number;
  turnSeconds: number;
  wordsTyped: number;
  mistakesThisTurn: number;
  turn: number;
  message?: string;
};
type Result = {
  score: number;
  elapsed: number;
  hits: number;
  mistakes: number;
  completedWaves: number;
  outcome: "left" | "defeated" | "cleared";
  hp?: number;
};
type WaveClear = {
  wave: number;
  hp: number;
  nextTurnSeconds: number;
  nextMonsterCount: number;
  nextFloorName: string;
};
type Position = { x: number; y: number; size: number };
type Impact = { target: "player" | "monster" | "power"; label: string };
type Direction = "up" | "down" | "left" | "right";

type Props = {
  open: boolean;
  onClose: () => void;
  onResult?: (score: number) => void;
};

function MonsterPortrait(props: {
  name: string;
  kind: Battle["kind"];
  wave: number;
}): JSXElement {
  const src = (): string =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      monsterSvg(props.kind, appearanceForWave(props.wave).floorIndex),
    )}`;
  return (
    <img
      src={src()}
      alt={`${props.name} portrait`}
      class="h-20 w-20 drop-shadow-lg"
    />
  );
}

/** One "how to play" line with a big emoji. */
function HowToLine(props: { icon: string; children: JSXElement }): JSXElement {
  return (
    <li class="flex items-start gap-3">
      <span class="text-2xl leading-none" aria-hidden="true">
        {props.icon}
      </span>
      <span class="pt-0.5">{props.children}</span>
    </li>
  );
}

export function TypingRpgModal(props: Props): JSXElement {
  const [phase, setPhase] = createSignal<
    "intro" | "loading" | "playing" | "results"
  >("intro");
  const [battle, setBattle] = createSignal<Battle | null>(null);
  const [typed, setTyped] = createSignal("");
  const [wrongKey, setWrongKey] = createSignal(false);
  const [prompt, setPrompt] = createSignal("");
  const [objective, setObjective] = createSignal("Defeat the monsters · 0/3");
  const [dialogue, setDialogue] = createSignal<string | null>(null);
  const [position, setPosition] = createSignal<Position>();
  const [result, setResult] = createSignal<Result>();
  const [waveClear, setWaveClear] = createSignal<WaveClear | null>(null);
  const [bestWave, setBestWave] = createSignal(0);
  const [mode, setMode] = createSignal<QuestMode>("normal");
  const [fastUnlocked, setFastUnlocked] = createSignal(false);
  const [reward, setReward] = createSignal<
    TypingQuestReward | "pending" | "error"
  >();
  const [impact, setImpact] = createSignal<Impact | null>(null);
  // monster battles (BattleScreen) and the hero's level for this run
  const [encounter, setEncounter] = createSignal<
    (Encounter & { playerHp: number; key: number }) | null
  >(null);
  const [hero, setHero] = createSignal({
    level: 1,
    xp: 0,
    potions: START_POTIONS,
  });
  const [levelUp, setLevelUp] = createSignal<string>();
  // quest map, spells and monster book
  const lv = useGameLevel(() => props.open);
  const arcade = useArcade(() => props.open);
  const [pickedArea, setPickedArea] = createSignal(0);
  /** the area this run is in (null = endless) */
  const [runArea, setRunArea] = createSignal<number | null>(null);
  const [areaReward, setAreaReward] = createSignal<{
    stars: number;
    coins: number;
  } | null>(null);
  const [bookToast, setBookToast] = createSignal<string>();
  let healsUsed = 0;
  const mySpells = (): ("fire" | "ice" | "zap")[] =>
    SPELL_IDS.filter((sp) => lv.groupDone(SPELL_GROUP[sp].id));
  const found = (id: number): boolean => arcade.stars("qbook", id) > 0;
  const pickedOpen = (): boolean => {
    const a = AREAS[pickedArea()];
    return a !== undefined && areaOpen(a, lv.groupDone);
  };
  /** area runs: the area stars; endless: stars from waves cleared */
  const resultStars = (): number =>
    runArea() === null
      ? questStars(result()?.completedWaves ?? 0)
      : (areaReward()?.stars ?? 0);
  let encounterKey = 0;
  let containerRef: HTMLDivElement | undefined;
  let inputRef: HTMLInputElement | undefined;
  let game: Phaser.Game | null = null;
  let latestBattle: Battle | null = null;
  let cachedWords: string[] | undefined;
  let impactTimeout: ReturnType<typeof setTimeout> | undefined;
  let wrongKeyTimeout: ReturnType<typeof setTimeout> | undefined;
  let runId = 0;
  let activeRewardRunId: string | undefined;
  let pointerStartedAt = 0;

  const startMoving = (direction: Direction): void => {
    pointerStartedAt = performance.now();
    game?.events.emit("rpg-move-start", direction);
  };
  const stopMoving = (direction: Direction): void => {
    game?.events.emit("rpg-move-stop", direction);
  };
  const nudgeOnTap = (direction: Direction, detail: number): void => {
    if (detail === 0 || performance.now() - pointerStartedAt < 150) {
      game?.events.emit("rpg-nudge", direction);
    }
  };

  const showImpact = (next: Impact): void => {
    if (impactTimeout !== undefined) clearTimeout(impactTimeout);
    setImpact(next);
    impactTimeout = setTimeout(() => {
      setImpact(null);
      impactTimeout = undefined;
    }, 550);
  };
  const rewardMessage = (): string => {
    const claim = reward();
    if (result()?.completedWaves === 0) return "Clear wave 1 to earn coins.";
    if (claim === "pending" || claim === undefined) {
      return "Claiming quest coins…";
    }
    if (claim === "error") {
      return "Could not confirm the coin reward. Check your balance.";
    }
    return "This run's coin reward has already been claimed.";
  };
  const rewardClaim = (): TypingQuestReward | undefined => {
    const claim = reward();
    return typeof claim === "object" ? claim : undefined;
  };

  const requestRunReward = (
    clear: Result,
    ticket: string,
    serial: number,
  ): void => {
    setReward("pending");
    void claimTypingQuestReward(clear, ticket).then(
      (claimed) => {
        if (runId !== serial) return;
        setReward(claimed);
        if (claimed.bestWave !== undefined) {
          setBestWave(claimed.bestWave);
        }
      },
      (error: unknown) => {
        console.error("Failed to claim Typing Quest coins:", error);
        if (runId === serial) setReward("error");
      },
    );
  };

  const cleanup = (): void => {
    runId++;
    activeRewardRunId = undefined;
    if (impactTimeout !== undefined) clearTimeout(impactTimeout);
    if (wrongKeyTimeout !== undefined) clearTimeout(wrongKeyTimeout);
    wrongKeyTimeout = undefined;
    setWrongKey(false);
    impactTimeout = undefined;
    setImpact(null);
    game?.destroy(true);
    game = null;
    latestBattle = null;
    setBattle(null);
    setEncounter(null);
    setHero({ level: 1, xp: 0, potions: START_POTIONS });
    setDialogue(null);
    setTyped("");
    setObjective("Defeat the monsters · 0/3");
    setPosition(undefined);
    setResult(undefined);
    setWaveClear(null);
    setReward(undefined);
    setAreaReward(null);
    setPhase("intro");
  };

  const start = async (
    selectedMode: QuestMode,
    area: number | null = null,
  ): Promise<void> => {
    if (phase() === "loading") return;
    if (selectedMode === "fast" && !fastUnlocked()) return;
    const areaInfo = area === null ? undefined : AREAS[area];
    if (
      area !== null &&
      (areaInfo === undefined || !areaOpen(areaInfo, lv.groupDone))
    ) {
      return;
    }
    setMode(selectedMode);
    setRunArea(area);
    setAreaReward(null);
    healsUsed = 0;
    runId++;
    const thisRun = runId;
    activeRewardRunId = undefined;
    const onResult = props.onResult;
    game?.destroy(true);
    if (impactTimeout !== undefined) clearTimeout(impactTimeout);
    if (wrongKeyTimeout !== undefined) clearTimeout(wrongKeyTimeout);
    wrongKeyTimeout = undefined;
    setWrongKey(false);
    impactTimeout = undefined;
    setImpact(null);
    game = null;
    latestBattle = null;
    setBattle(null);
    setEncounter(null);
    setHero({ level: 1, xp: 0, potions: START_POTIONS });
    setDialogue(null);
    setTyped("");
    setObjective("Defeat the monsters · 0/3");
    setResult(undefined);
    setWaveClear(null);
    setReward(undefined);
    setPhase("loading");
    try {
      const words =
        cachedWords ??
        prepareRpgWords(
          await realWords(
            "english_1k",
            80,
            (word) => word.length >= 3 && word.length <= 7,
          ),
        );
      cachedWords = words;
      if (!props.open) return;
      const run = await startTypingQuestRun(selectedMode);
      if (!props.open || runId !== thisRun) return;
      setMode(run.mode);
      const rewardRunId = run.runId;
      activeRewardRunId = rewardRunId;
      setBestWave(run.bestWave);
      setPhase("playing");
      await Promise.resolve();
      if (containerRef === undefined) return;
      const nextGame = await createTypingRpgGame(
        containerRef,
        words,
        run.mode,
        area,
      );
      if (!props.open) {
        nextGame.destroy(true);
        return;
      }
      game = nextGame;
      game.events.on("rpg-player-position", setPosition);
      game.events.on("rpg-resume-input", () => {
        setTimeout(() => inputRef?.focus(), 0);
      });
      game.events.on("rpg-prompt", setPrompt);
      game.events.on("rpg-objective", setObjective);
      game.events.on("rpg-wave-clear", (next: WaveClear | null) => {
        setWaveClear(next);
        // a fresh heal for each new wave
        if (next !== null) setHero((h) => ({ ...h, potions: h.potions + 1 }));
      });
      game.events.on(
        "rpg-encounter",
        (next: Encounter & { playerHp: number }) => {
          setEncounter({ ...next, key: ++encounterKey });
        },
      );
      game.events.on("rpg-battle", (next: Battle | null) => {
        const current = latestBattle;
        latestBattle = next;
        setBattle(next);
        if (
          next === null ||
          next.word !== current?.word ||
          next.turn !== current?.turn ||
          next.stage !== current?.stage
        ) {
          setTyped("");
        }
        if (next?.stage === "typing" && current?.stage !== "typing") {
          setTimeout(() => inputRef?.focus(), 0);
        } else if (next?.stage === "typing" && current === null) {
          setTimeout(() => inputRef?.focus(), 0);
        }
      });
      game.events.on("rpg-dialogue", setDialogue);
      game.events.on("rpg-word-hit", () =>
        showImpact({ target: "power", label: "+2 power" }),
      );
      game.events.on("rpg-turn-hit", (damage: number) =>
        showImpact({ target: "monster", label: `−${damage} HP` }),
      );
      game.events.on("rpg-enemy-hit", (damage: number) =>
        showImpact({ target: "player", label: `−${damage} HP` }),
      );
      game.events.on("rpg-result", (next: Result) => {
        setResult(next);
        setBattle(null);
        setEncounter(null);
        setWaveClear(null);
        setReward(undefined);
        setPhase("results");
        if (next.completedWaves > 0) {
          requestRunReward(next, rewardRunId, thisRun);
          onResult?.(next.score);
        }
        if (area !== null && next.outcome === "cleared") {
          const stars = areaStars({
            cleared: true,
            hp: next.hp ?? 0,
            maxHp: playerMaxHp(run.mode),
            healsUsed,
          });
          setAreaReward({ stars, coins: 0 });
          void claimArcadeStars("qmap", area + 1, stars).then((coins) => {
            if (runId === thisRun) setAreaReward({ stars, coins });
          });
        }
      });
    } catch (error) {
      setPhase("intro");
      showErrorNotification("Could not start Typing Quest", { error });
    }
  };

  /** A battle finished: XP, level ups, then back to the map. */
  const onBattleEnd = (raw: BattleEnd): void => {
    let e = raw;
    const enc = encounter();
    let heroHp = e.heroHp;
    const h = hero();
    if (e.potions < h.potions) healsUsed += h.potions - e.potions;
    if (e.won && enc !== null) {
      // a beaten mimic drops a heal
      if (enc.kind === "mimic") {
        e = { ...e, potions: e.potions + 1 };
        setBookToast("🎁 The mimic dropped a heal!");
        setTimeout(() => setBookToast(undefined), 2600);
      }
      // the monster book
      const id = bookIdFor(enc);
      if (id !== undefined && !found(id)) {
        const entry = BOOK.find((b) => b.id === id);
        void claimArcadeStars("qbook", id, 1).then((coins) => {
          setBookToast(
            `📖 New in your monster book: ${entry?.name ?? enc.name}!${coins > 0 ? ` +${coins} coins` : ""}`,
          );
          setTimeout(() => setBookToast(undefined), 3000);
        });
      }
      const next = gainXp(h.level, h.xp, enc.maxHp);
      if (next.levelsUp > 0) {
        heroHp = Math.min(
          playerMaxHp(mode()),
          heroHp + LEVEL_UP_HEAL * next.levelsUp,
        );
        setLevelUp(
          `⭐ Level up! You're level ${next.level} - stronger hits and +${LEVEL_UP_HEAL} HP`,
        );
        setTimeout(() => setLevelUp(undefined), 2600);
      }
      setHero({ level: next.level, xp: next.xp, potions: e.potions });
    } else {
      setHero({ ...h, potions: e.potions });
    }
    setEncounter(null);
    game?.events.emit("rpg-battle-end", { ...e, heroHp });
  };

  const handleTyping = (value: string): void => {
    const target = battle()?.word;
    if (
      target === undefined ||
      battle()?.stage !== "typing" ||
      !battle()?.ready
    ) {
      return;
    }
    const previous = typed();
    if (!target.toLowerCase().startsWith(value.toLowerCase())) {
      if (value.length > previous.length) {
        game?.events.emit("rpg-miss");
        setWrongKey(true);
        if (wrongKeyTimeout !== undefined) clearTimeout(wrongKeyTimeout);
        wrongKeyTimeout = setTimeout(() => setWrongKey(false), 700);
      }
      if (inputRef !== undefined) inputRef.value = previous;
      return;
    }
    setTyped(value);
    if (value.toLowerCase() === target.toLowerCase()) {
      setTyped("");
      game?.events.emit("rpg-attack");
    }
  };

  createEffect(() => {
    if (!props.open) {
      cleanup();
      cachedWords = undefined;
    } else {
      void getTypingQuestStatus().then(
        (status) => setFastUnlocked(status.fastUnlocked),
        () => setFastUnlocked(false),
      );
    }
  });
  onCleanup(cleanup);

  const frameLayout = createMemo((): "pick" | "playing" | "compact" => {
    if (phase() === "playing") return "playing";
    if (phase() === "intro") return "pick";
    return "compact";
  });

  return (
    <Show when={props.open}>
      <GameModalFrame
        layout={frameLayout()}
        needsKeyboard={false}
        onClose={() => props.onClose()}
      >
        <Show when={phase() === "intro"}>
          <GamePickLayout
            header={
              <GameModalHeader
                title="Typing Quest"
                onClose={() => props.onClose()}
              />
            }
            footer={
              <div class="grid gap-2">
                <GameSetupPrimaryAction
                  text={`Go to ${AREAS[pickedArea()]?.name ?? "the quest"}`}
                  disabled={!lv.ready() || !pickedOpen()}
                  onClick={() => void start("normal", pickedArea())}
                />
                <div class="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    class="w-full cursor-pointer rounded-xl bg-sub-alt py-2.5 text-sm font-bold text-text transition-opacity hover:opacity-90"
                    onClick={() => void start("normal")}
                  >
                    ♾️ Endless quest
                  </button>
                  <button
                    type="button"
                    class="w-full cursor-pointer rounded-xl bg-sub-alt py-2.5 text-sm font-bold text-text transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={!fastUnlocked()}
                    onClick={() => void start("fast")}
                  >
                    ⚡ Fast mode
                  </button>
                </div>
              </div>
            }
          >
            <GameHowTo
              tips={[
                "🗺️ Pick an area, beat its boss",
                "⚔️ Bump a monster to battle",
                "🔥 Lessons open spells",
              ]}
            >
              <ul class="grid gap-3 font-kid text-base text-text">
                <HowToLine icon="🗺️">
                  Walk with the arrow keys (or WASD).
                </HowToLine>
                <HowToLine icon="⚔️">
                  Bump into a monster to start a battle! Type a move&apos;s name
                  - quick, power, guard or heal - then type its words before the
                  timer runs out.
                </HowToLine>
                <HowToLine icon="⭐">
                  Fast and no mistakes = a critical hit. Win battles to earn XP
                  and level up!
                </HowToLine>
                <HowToLine icon="❤️">
                  You have {playerMaxHp("normal")} HP and {START_POTIONS} heals
                  (one more each wave) - be careful.
                </HowToLine>
                <HowToLine icon="👑">
                  Each area has 2 waves of monsters, then a boss. Bosses charge
                  a big attack - type guard when they do!
                </HowToLine>
                <HowToLine icon="🔥">
                  Finish lesson rows to learn spells: Fire (Home Row), Ice (Top
                  Row) and Zap (Bottom Row). Each area is weak to one spell.
                </HowToLine>
                <HowToLine icon="⭐">
                  Area stars: beat the boss · keep half your HP · win without a
                  heal. {COINS_PER_AREA_STAR} coins for each new star.
                </HowToLine>
                <HowToLine icon="📖">
                  Every new monster you beat goes in your monster book (+
                  {BOOK_COINS} coins).
                </HowToLine>
                <HowToLine icon="🪙">
                  Endless quest: beat every monster, then keep going or leave
                  with coins.
                </HowToLine>
              </ul>
            </GameHowTo>
            <GameSetupSection title="Quest map">
              <div class="grid grid-cols-2 gap-2">
                <For each={AREAS}>
                  {(a) => {
                    const open = (): boolean => areaOpen(a, lv.groupDone);
                    const stars = (): number =>
                      arcade.stars("qmap", a.index + 1);
                    return (
                      <button
                        type="button"
                        disabled={!open()}
                        class={cn(
                          "grid cursor-pointer gap-0.5 rounded-xl border-2 p-2 text-left font-kid disabled:cursor-default",
                          pickedArea() === a.index
                            ? "border-main bg-main/15"
                            : "border-transparent bg-sub-alt",
                          !open() && "opacity-60",
                        )}
                        onClick={() => setPickedArea(a.index)}
                      >
                        <span class="flex items-center gap-2 text-base font-bold text-text">
                          <img
                            src={monsterSrc(a.boss.kind, a.index, {
                              boss: true,
                            })}
                            alt=""
                            class="h-9 w-9"
                          />
                          <span>
                            {a.emoji} {a.name}
                          </span>
                        </span>
                        <span class="text-xs text-sub">
                          👑 {a.boss.name} · {a.tip}
                        </span>
                        <Show
                          when={open()}
                          fallback={
                            <span class="text-xs text-sub">
                              <Fa icon="fa-lock" /> Finish {a.requiresName}
                            </span>
                          }
                        >
                          <span class="text-sm text-main">
                            {"★".repeat(stars())}
                            <span class="opacity-30">
                              {"★".repeat(3 - stars())}
                            </span>
                          </span>
                        </Show>
                      </button>
                    );
                  }}
                </For>
              </div>
            </GameSetupSection>
            <GameSetupSection
              title={`Monster book · ${BOOK.filter((b) => found(b.id)).length}/${BOOK.length}`}
            >
              <div class="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                <For each={BOOK}>
                  {(b) => (
                    <div
                      class={cn(
                        "grid justify-items-center rounded-lg p-1",
                        b.boss ? "bg-main/15" : "bg-sub-alt",
                      )}
                      title={found(b.id) ? b.name : "Not found yet"}
                    >
                      <img
                        src={monsterSrc(b.kind, b.floorIndex, { boss: b.boss })}
                        alt={found(b.id) ? b.name : "unknown monster"}
                        class={cn(
                          "h-9 w-9",
                          !found(b.id) && "opacity-40 brightness-0",
                        )}
                      />
                      <span class="w-full truncate text-center text-[0.6rem] text-sub">
                        {found(b.id) ? b.name : "???"}
                      </span>
                    </div>
                  )}
                </For>
              </div>
            </GameSetupSection>
            <GameSetupSection title="Spells">
              <div class="flex flex-wrap gap-2 font-kid text-sm">
                <For each={SPELL_IDS}>
                  {(sp) => (
                    <span
                      class={cn(
                        "rounded-full px-3 py-1",
                        mySpells().includes(sp)
                          ? "bg-main text-bg"
                          : "bg-sub-alt text-sub",
                      )}
                    >
                      {sp === "fire"
                        ? "🔥 Fire"
                        : sp === "ice"
                          ? "❄️ Ice"
                          : "⚡ Zap"}
                      {mySpells().includes(sp)
                        ? ""
                        : ` · finish ${SPELL_GROUP[sp].name}`}
                    </span>
                  )}
                </For>
              </div>
            </GameSetupSection>
            <GameSetupMore>
              <GameSetupSection title="Controls">
                <p class="text-em-sm text-sub">
                  Hold arrows or WASD to move. Talk to Tappy the Guide with
                  Enter. Monsters patrol; type as many words as you can during
                  each battle turn. Battles use common English words.
                </p>
              </GameSetupSection>
              <GameSetupSection title="Rewards">
                <p class="text-em-sm text-sub">
                  Start with 100 HP and no healing. Typing turns shrink from 20
                  to 8 seconds. First completed run: 100 coins. Next 10: 10
                  coins each; later runs: 1 coin. Bonus clears reset daily.
                  Deeper waves add up to 10 depth coins per normal run.
                </p>
              </GameSetupSection>
              <GameSetupSection title="Fast mode">
                <p class="text-em-sm text-sub">
                  50 HP, 8-second turns, double run coins, plus 8 depth coins
                  per extra wave (up to 80 per run). Modes share 10 daily bonus
                  clears and an 80-unit daily depth pool.{" "}
                  {fastUnlocked()
                    ? "Unlocked."
                    : "Unlock with two 30-second English tests at 40+ WPM and 95%+ accuracy."}
                </p>
              </GameSetupSection>
            </GameSetupMore>
          </GamePickLayout>
        </Show>

        <Show when={phase() === "loading"}>
          <div class="py-12 text-center text-sub">Loading quest…</div>
        </Show>

        <Show when={phase() === "playing"}>
          <div
            ref={(element) => {
              containerRef = element;
            }}
            class="h-full w-full"
          ></div>
          <Show when={position() && getAuthenticatedUser()?.uid}>
            {(uid) => (
              <div
                class="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-sub-alt ring-2 ring-main"
                style={{
                  left: `${position()?.x ?? 0}px`,
                  top: `${position()?.y ?? 0}px`,
                  width: `${position()?.size ?? 28}px`,
                  height: `${position()?.size ?? 28}px`,
                }}
              >
                <UserAvatar uid={uid()} class="h-full w-full" />
              </div>
            )}
          </Show>
          <div
            class="pointer-events-none absolute top-3 left-16 z-10 max-w-[calc(100%-15rem)] rounded-2xl bg-game-cream px-3 py-1.5 font-kid text-sm font-bold text-game-ink shadow-[0_3px_0_rgb(43_33_64/0.3)]"
            aria-live="polite"
          >
            {objective()} · Best {bestWave()}
          </div>
          <div class="pointer-events-none absolute right-3 bottom-3 left-3 z-20 rounded-full bg-game-cream/95 px-4 py-2 text-center font-kid text-sm font-semibold text-game-ink shadow-[0_3px_0_rgb(43_33_64/0.3)]">
            {prompt()}
          </div>
          <Show when={battle() === null && dialogue() === null}>
            <div class="absolute bottom-16 left-3 z-20 grid touch-none grid-cols-3 gap-1.5 rounded-double bg-game-ink/45 p-2 font-kid">
              <div></div>
              <button
                type="button"
                class="press-3d h-12 w-12 rounded-xl bg-game-cream text-xl font-bold text-game-ink [--press-color:rgb(43_33_64/0.35)]"
                aria-label="Move up"
                onPointerDown={() => startMoving("up")}
                onPointerUp={() => stopMoving("up")}
                onPointerLeave={() => stopMoving("up")}
                onPointerCancel={() => stopMoving("up")}
                onClick={(event) => nudgeOnTap("up", event.detail)}
              >
                ↑
              </button>
              <div></div>
              <button
                type="button"
                class="press-3d h-12 w-12 rounded-xl bg-game-cream text-xl font-bold text-game-ink [--press-color:rgb(43_33_64/0.35)]"
                aria-label="Move left"
                onPointerDown={() => startMoving("left")}
                onPointerUp={() => stopMoving("left")}
                onPointerLeave={() => stopMoving("left")}
                onPointerCancel={() => stopMoving("left")}
                onClick={(event) => nudgeOnTap("left", event.detail)}
              >
                ←
              </button>
              <button
                type="button"
                class="press-3d h-12 w-12 rounded-xl bg-game-cream text-xl font-bold text-game-ink [--press-color:rgb(43_33_64/0.35)]"
                aria-label="Move down"
                onPointerDown={() => startMoving("down")}
                onPointerUp={() => stopMoving("down")}
                onPointerLeave={() => stopMoving("down")}
                onPointerCancel={() => stopMoving("down")}
                onClick={(event) => nudgeOnTap("down", event.detail)}
              >
                ↓
              </button>
              <button
                type="button"
                class="press-3d h-12 w-12 rounded-xl bg-game-cream text-xl font-bold text-game-ink [--press-color:rgb(43_33_64/0.35)]"
                aria-label="Move right"
                onPointerDown={() => startMoving("right")}
                onPointerUp={() => stopMoving("right")}
                onPointerLeave={() => stopMoving("right")}
                onPointerCancel={() => stopMoving("right")}
                onClick={(event) => nudgeOnTap("right", event.detail)}
              >
                →
              </button>
              <button
                type="button"
                class="press-3d col-span-3 h-11 rounded-xl bg-game-yellow text-base font-bold text-game-ink [--press-color:rgb(43_33_64/0.35)]"
                onClick={() => game?.events.emit("rpg-interact")}
              >
                💬 Talk
              </button>
            </div>
          </Show>
          <Show when={dialogue()}>
            {(message) => (
              <div class="absolute inset-0 z-20 flex items-center justify-center bg-bg/75 p-4">
                <div class="flex w-full max-w-md items-start gap-3 rounded-double bg-bg p-5 font-kid text-text shadow-2xl">
                  <Mascot mood="happy" size={64} />
                  <div class="grid gap-4">
                    <p class="text-lg">{message()}</p>
                    <Button
                      chunky
                      active
                      text="Got it"
                      onClick={() => {
                        setDialogue(null);
                        game?.events.emit("rpg-close-dialogue");
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </Show>
          <Show when={waveClear()}>
            {(clear) => (
              <div class="absolute inset-0 z-20 flex items-center justify-center bg-bg/80 p-4">
                <div class="grid w-full max-w-md justify-items-center rounded-double bg-bg p-6 text-center font-kid text-text shadow-2xl">
                  <Mascot
                    mood="cheer"
                    size={80}
                    class="mb-2 animate-game-pop motion-reduce:animate-none"
                  />
                  <h3 class="mb-3 text-2xl font-bold text-main">
                    Wave {clear().wave} cleared!
                  </h3>
                  <p class="mb-2">
                    HP: {clear().hp}/{playerMaxHp(mode())} · No recovery
                  </p>
                  <p class="mb-5 text-em-sm text-sub">
                    Next floor: {clear().nextFloorName} ·{" "}
                    {clear().nextMonsterCount} monsters ·{" "}
                    {clear().nextTurnSeconds}s per turn
                  </p>
                  <div class="flex flex-wrap justify-center gap-3">
                    <Button
                      chunky
                      size="lg"
                      active
                      fa={{ icon: "fa-arrow-right" }}
                      text="Keep going"
                      onClick={() => game?.events.emit("rpg-continue")}
                    />
                    <Button
                      chunky
                      size="lg"
                      fa={{ icon: "fa-coins" }}
                      text="Leave with coins"
                      onClick={() => game?.events.emit("rpg-leave")}
                    />
                  </div>
                </div>
              </div>
            )}
          </Show>
          <Show when={encounter()} keyed>
            {(enc) => (
              <BattleScreen
                encounter={enc}
                hero={{
                  hp: enc.playerHp,
                  maxHp: playerMaxHp(mode()),
                  level: hero().level,
                  xp: hero().xp,
                  potions: hero().potions,
                }}
                words={cachedWords ?? []}
                turnSeconds={turnSecondsForWave(enc.wave, mode())}
                spells={mySpells()}
                {...(getAuthenticatedUser()?.uid === undefined
                  ? {}
                  : { avatarUid: getAuthenticatedUser()?.uid })}
                onEnd={onBattleEnd}
              />
            )}
          </Show>
          <Show when={bookToast()}>
            {(t) => (
              <div class="pointer-events-none absolute top-36 left-1/2 z-40 -translate-x-1/2 animate-game-pop rounded-full bg-game-cream px-5 py-2 font-kid text-base font-bold whitespace-nowrap text-game-ink shadow-lg">
                {t()}
              </div>
            )}
          </Show>
          <Show when={levelUp()}>
            {(t) => (
              <div class="pointer-events-none absolute top-24 left-1/2 z-40 -translate-x-1/2 animate-game-pop rounded-full bg-game-yellow px-5 py-2 font-kid text-lg font-bold whitespace-nowrap text-game-ink shadow-lg">
                {t()}
              </div>
            )}
          </Show>
          <Show when={battle()}>
            {(enemy) => (
              <div class="absolute inset-0 z-20 flex items-center justify-center bg-bg/75 p-4">
                <div class="w-full max-w-md rounded-double bg-bg p-5 font-kid shadow-2xl">
                  <div class="mb-1 text-em-xs font-bold tracking-widest text-sub uppercase">
                    Wave {enemy().wave} · typing turn {enemy().turn}
                  </div>
                  <div
                    class={cn(
                      "mb-4 rounded-full px-3 py-2 text-center text-base font-bold",
                      enemy().stage === "typing"
                        ? "bg-game-green text-game-ink"
                        : "bg-game-red text-game-cream",
                    )}
                    aria-live="polite"
                  >
                    {enemy().stage === "typing"
                      ? enemy().ready
                        ? "⚔️ Your turn - type words!"
                        : "Tap the typing box to start"
                      : enemy().hp === 0
                        ? "🎉 Monster defeated!"
                        : enemy().message?.includes("hit you")
                          ? "Ouch! The monster attacked"
                          : "Monster's turn…"}
                  </div>
                  <div class="mb-4 grid grid-cols-[1fr_auto_1fr] items-start gap-3 text-center">
                    <div class="min-w-0">
                      <div
                        class={cn(
                          "relative mx-auto mb-2 flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-main bg-bg transition-transform duration-150",
                          impact()?.target === "player" &&
                            "scale-110 ring-4 ring-error",
                        )}
                      >
                        <Show
                          when={getAuthenticatedUser()?.uid}
                          fallback={<span class="text-3xl">🙂</span>}
                        >
                          {(uid) => (
                            <UserAvatar
                              uid={uid()}
                              size={80}
                              class="h-full w-full"
                            />
                          )}
                        </Show>
                        <Show when={impact()?.target === "player"}>
                          <span
                            class="absolute inset-x-0 bottom-0 bg-bg/85 text-em-xs font-bold text-error"
                            aria-live="polite"
                          >
                            {impact()?.label}
                          </span>
                        </Show>
                      </div>
                      <div class="text-em-sm font-bold text-text">You</div>
                      <div class="text-em-xs text-sub">
                        {enemy().playerHp}/{playerMaxHp(mode())} HP
                      </div>
                      <div class="mt-1 h-2 rounded bg-bg">
                        <div
                          class="h-2 rounded bg-main motion-safe:transition-[width] motion-safe:duration-300"
                          style={{
                            width: `${(enemy().playerHp / playerMaxHp(mode())) * 100}%`,
                          }}
                        ></div>
                      </div>
                    </div>
                    <span class="pt-7 text-em-sm font-bold text-sub">VS</span>
                    <div class="min-w-0">
                      <div
                        class={cn(
                          "relative mx-auto mb-2 flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-error bg-bg transition-transform duration-150",
                          impact()?.target === "monster" &&
                            "scale-110 ring-4 ring-main",
                          enemy().stage === "enemy" &&
                            !enemy().message?.includes("hit you") &&
                            "animate-pulse",
                        )}
                      >
                        <MonsterPortrait
                          name={enemy().name}
                          kind={enemy().kind}
                          wave={enemy().wave}
                        />
                        <Show when={impact()?.target === "monster"}>
                          <span
                            class="absolute inset-x-0 bottom-0 bg-bg/85 text-em-xs font-bold text-main"
                            aria-live="polite"
                          >
                            {impact()?.label}
                          </span>
                        </Show>
                      </div>
                      <div
                        class="truncate text-em-sm font-bold text-text"
                        title={enemy().name}
                      >
                        {enemy().name}
                      </div>
                      <div class="text-em-xs text-sub">
                        {enemy().hp}/{enemy().maxHp} HP
                      </div>
                      <div class="mt-1 h-2 rounded bg-bg">
                        <div
                          class="h-2 rounded bg-error motion-safe:transition-[width] motion-safe:duration-300"
                          style={{
                            width: `${(100 * enemy().hp) / enemy().maxHp}%`,
                          }}
                        ></div>
                      </div>
                    </div>
                  </div>
                  <Show
                    when={enemy().stage === "typing"}
                    fallback={
                      <p class="rounded bg-bg p-4 text-center text-xl font-bold text-text">
                        {enemy().message ??
                          `${enemy().name} prepares to attack…`}
                      </p>
                    }
                  >
                    <p class="mb-2 text-em-sm text-main">
                      {enemy().ready ? "Your turn" : "Tap the box to start"}:{" "}
                      {enemy().seconds}s · {enemy().wordsTyped} words typed
                    </p>
                    <div
                      class="mb-3 h-2 overflow-hidden rounded bg-bg"
                      role="progressbar"
                      aria-label="Time left in your turn"
                      aria-valuemin={0}
                      aria-valuemax={enemy().turnSeconds}
                      aria-valuenow={enemy().seconds}
                    >
                      <div
                        class={cn(
                          "h-full rounded",
                          enemy().seconds <= 3 ? "bg-error" : "bg-main",
                        )}
                        style={{
                          width: `${(enemy().seconds / enemy().turnSeconds) * 100}%`,
                        }}
                      ></div>
                    </div>
                    <p class="mb-3 text-em-xs text-sub">
                      Damage ready: {enemy().wordsTyped * 2} · No-mistake bonus:
                      +
                      {enemy().wordsTyped > 0 && enemy().mistakesThisTurn === 0
                        ? 2
                        : 0}
                      <Show when={impact()?.target === "power"}>
                        <span
                          class="ml-2 font-bold text-main"
                          aria-live="polite"
                        >
                          {impact()?.label}
                        </span>
                      </Show>
                    </p>
                    <div class="mb-3 rounded-double bg-game-cream p-3 text-center text-3xl font-bold tracking-wide text-game-ink">
                      <span class="text-game-green">
                        {enemy().word.slice(0, typed().length)}
                      </span>
                      {enemy().word.slice(typed().length)}
                    </div>
                    <input
                      ref={(element) => {
                        inputRef = element;
                      }}
                      class={cn(
                        "w-full rounded-double border-4 bg-game-cream p-3 text-center text-2xl font-bold text-game-ink outline-none",
                        wrongKey()
                          ? "animate-game-shake border-game-red motion-reduce:animate-none"
                          : "border-game-ink/15 focus:border-game-blue",
                      )}
                      aria-label={`Type ${enemy().word} to attack`}
                      autocomplete="off"
                      autocapitalize="off"
                      spellcheck={false}
                      value={typed()}
                      onFocus={() => game?.events.emit("rpg-input-focus")}
                      onBlur={() => game?.events.emit("rpg-input-blur")}
                      onInput={(event) =>
                        handleTyping(event.currentTarget.value)
                      }
                    />
                    <Show when={wrongKey()}>
                      <p
                        class="mt-2 text-center text-em-xs text-error"
                        aria-live="polite"
                      >
                        Wrong key—try the next letter again.
                      </p>
                    </Show>
                  </Show>
                </div>
              </div>
            )}
          </Show>
        </Show>

        <Show when={phase() === "results"}>
          <div class="relative grid shrink-0 justify-items-center overflow-hidden pt-10 text-center font-kid">
            <Show when={resultStars() >= 2}>
              <Confetti />
            </Show>
            <Mascot
              mood={result()?.outcome === "defeated" ? "thinking" : "cheer"}
              size={88}
              class="mb-2 animate-game-pop motion-reduce:animate-none"
            />
            <div class="mb-2 text-3xl font-bold text-main">
              {result()?.outcome === "cleared"
                ? `${AREAS[runArea() ?? 0]?.name ?? "Area"} cleared! 👑`
                : result()?.outcome === "defeated"
                  ? "Good try, hero!"
                  : "Well played! ✨"}
            </div>
            <div class="mb-3">
              <StarRating stars={resultStars()} />
            </div>
            <Show
              when={runArea() !== null}
              fallback={
                <p class="mb-4 text-sub">
                  {result()?.completedWaves}{" "}
                  {result()?.completedWaves === 1 ? "wave" : "waves"} cleared ·{" "}
                  {result()?.outcome === "defeated"
                    ? "You were defeated"
                    : "You left safely"}
                </p>
              }
            >
              <p class="mb-4 text-sub">
                <Show
                  when={result()?.outcome === "cleared"}
                  fallback={
                    <>Beat {AREAS[runArea() ?? 0]?.boss.name} to earn stars!</>
                  }
                >
                  You beat {AREAS[runArea() ?? 0]?.boss.name}!
                  <Show when={(areaReward()?.coins ?? 0) > 0}>
                    {" "}
                    +{areaReward()?.coins} coins for new stars
                  </Show>
                </Show>
              </p>
            </Show>
            <p class="mb-1 text-text">
              {result()?.hits} successful attacks · {result()?.mistakes}{" "}
              mistakes
            </p>
            <p class="mb-5 text-text">
              Time {result()?.elapsed}s · Score {result()?.score}
            </p>
            <div
              class="mb-5 w-full max-w-sm rounded-double bg-sub-alt p-4"
              aria-live="polite"
            >
              <p class="mb-1 text-em-sm font-bold text-sub">Run reward</p>
              <Show
                when={rewardClaim()}
                fallback={<p class="text-em-sm text-text">{rewardMessage()}</p>}
              >
                {(claim) => (
                  <Show
                    when={claim().coins > 0}
                    fallback={
                      <p class="text-em-sm text-sub">{rewardMessage()}</p>
                    }
                  >
                    <p class="text-4xl font-bold text-main">
                      +{claim().coins} coins
                    </p>
                    <p class="mt-1 text-em-xs text-sub">
                      Run {claim().baseCoins} · Depth {claim().depthCoins}
                      <Show when={claim().bestWave}>
                        {" "}
                        · Best wave {claim().bestWave}
                      </Show>
                    </p>
                    <p class="mt-1 text-em-sm text-text">
                      {claim().firstClear
                        ? "First-clear bonus!"
                        : claim().baseCoins === (mode() === "fast" ? 20 : 10)
                          ? `${10 - (claim().bonusRepeatClears ?? 10)} bonus clears left today`
                          : "Daily bonus clears used · Keep farming!"}
                    </p>
                  </Show>
                )}
              </Show>
            </div>
            <Show when={reward() === "error"}>
              <div class="mb-4">
                <Button
                  chunky
                  fa={{ icon: "fa-redo-alt" }}
                  text="Retry coin claim"
                  onClick={() => {
                    const clear = result();
                    if (
                      clear !== undefined &&
                      activeRewardRunId !== undefined
                    ) {
                      requestRunReward(clear, activeRewardRunId, runId);
                    }
                  }}
                />
              </div>
            </Show>
            <div class="flex flex-wrap justify-center gap-3">
              <Button
                chunky
                size="lg"
                active
                fa={{ icon: "fa-redo-alt" }}
                text="Play again"
                onClick={() => void start(mode(), runArea())}
              />
              <Button
                chunky
                size="lg"
                fa={{ icon: "fa-times" }}
                text="Done"
                onClick={() => props.onClose()}
              />
            </div>
          </div>
        </Show>
      </GameModalFrame>
    </Show>
  );
}
