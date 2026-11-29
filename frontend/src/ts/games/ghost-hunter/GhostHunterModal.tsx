import type Phaser from "phaser";

import {
  createEffect,
  createMemo,
  createSignal,
  For,
  JSXElement,
  onCleanup,
  Show,
  untrack,
} from "solid-js";

import type { TypingReport } from "../shared/typing-report";
import type { GameOverScene } from "./scenes/GameOverScene";

import { UserAvatar } from "../../components/common/UserAvatar";
import { getAuthenticatedUser } from "../../firebase";
import { LESSON_CHECKPOINT_MAX_WAVE } from "../../lessons/lesson-checkpoints";
import { getStudentGrade } from "../../lessons/lessons-data";
import { showErrorNotification } from "../../states/notifications";
import { cn } from "../../utils/cn";
import { DifficultySegmented } from "../components/DifficultySegmented";
import { GameModalFrame } from "../components/GameModalFrame";
import { GameModalHeader } from "../components/GameModalHeader";
import { GameMultiplayerRoomFooter } from "../components/GameMultiplayerRoomFooter";
import { GamePickLayout } from "../components/GamePickLayout";
import {
  GameResultOverlay,
  GameResultView,
} from "../components/GameResultOverlay";
import { GameSetupMore } from "../components/GameSetupMore";
import { GameSetupPrimaryAction } from "../components/GameSetupPrimaryAction";
import { GameSetupSection } from "../components/GameSetupSection";
import { groupWordListOptions } from "../components/groupWordListOptions";
import { InviteClassmates } from "../components/InviteClassmates";
import { MULTIPLAYER_UNLOCK_HINT_GHOST } from "../components/multiplayer-unlock-hints";
import { PracticeWords } from "../components/PracticeWords";
import { SoloTogetherToggle } from "../components/SoloTogetherToggle";
import { WordListPicker } from "../components/WordListPicker";
import { waveAccuracy, WaveEnd, waveStars } from "../shared/wave-result";
import { pickAllowed, useGameLevel } from "../use-game-level";
import {
  getWordListOptions,
  WordListOption,
} from "../word-defender/systems/vocab-pool";
import {
  DailyPlan,
  DAILY_WAVES,
  dailyDay,
  dailyPlan,
  getDailyWords,
  submitDailyScore,
} from "./daily-haunting";
import { DailyHauntingCard } from "./DailyHauntingCard";
import {
  createGhostHunterGame,
  GHOST_DIFFICULTIES,
  GameDifficulty,
} from "./game-config";
import {
  awardGhostPlayer,
  createGhostRoom,
  finishGhostRoom,
  GhostAction,
  GhostRoom,
  GhostWorld,
  joinGhostRoom,
  leaveGhostRoom,
  markGhostPlayerFinished,
  markGhostRoomPlaying,
  publishGhostWorld,
  startGhostRoom,
  submitGhostAction,
  subscribeGhostActions,
  subscribeGhostRoom,
  subscribeGhostWorld,
  updateGhostPlayerPosition,
} from "./ghost-multiplayer";

type GhostEnd = WaveEnd & { report?: TypingReport };

const toView = (d: GhostEnd): GameResultView => ({
  headline:
    d.cleared === true
      ? "Yard saved!"
      : d.wave >= 6
        ? "Ghost-catching hero!"
        : "Great ghost catching!",
  score: d.score,
  stars: waveStars(d),
  stats: [
    { label: "wave reached", value: String(d.wave) },
    { label: "ghosts caught", value: String(d.hits) },
    { label: "words per minute", value: String(d.report?.wpm ?? 0) },
    {
      label: "accuracy",
      value: `${d.report?.accuracy ?? waveAccuracy(d)}%`,
    },
  ],
});

const OPTIONS = getWordListOptions();
const MULTIPLAYER_OPTIONS = OPTIONS.slice(
  Math.max(
    0,
    OPTIONS.findIndex((option) => option.id === "all-keys"),
  ),
);

type Props = {
  open: boolean;
  onClose: () => void;
  multiplayerUnlocked?: boolean;
  initialMode?: "solo" | "together";
  lessonWords?: string[];
  onResult?: (
    score: number,
    wave: number,
    difficultyLabel: string,
    wordListGroup: string,
    /** a lesson checkpoint was beaten */
    cleared?: boolean,
  ) => void;
};

export function GhostHunterModal(props: Props): JSXElement {
  const [selected, setSelected] = createSignal<WordListOption>(
    OPTIONS[0] as WordListOption,
  );
  const [difficulty, setDifficulty] = createSignal<GameDifficulty>(
    GHOST_DIFFICULTIES[0] as GameDifficulty,
  );
  const [phase, setPhase] = createSignal<
    "pick" | "loading" | "lobby" | "playing" | "results"
  >("pick");
  const [mode, setMode] = createSignal<"solo" | "together">("solo");
  const [result, setResult] = createSignal<{
    view: GameResultView;
    multiplayer: boolean;
    practice: string[];
  } | null>(null);
  const [daily, setDaily] = createSignal(false);
  const [dailyNote, setDailyNote] = createSignal<string>();
  const [maxWave, setMaxWave] = createSignal<5 | 10>(5);
  const [roomCode, setRoomCode] = createSignal<string>();
  const [joinCode, setJoinCode] = createSignal("");
  const [room, setRoom] = createSignal<GhostRoom>();
  const [roomBusy, setRoomBusy] = createSignal(false);
  const [localPlayerPosition, setLocalPlayerPosition] = createSignal(0.5);
  let containerRef: HTMLDivElement | undefined;
  let game: Phaser.Game | null = null;
  let unsubscribeRoom: (() => void) | undefined;
  let unsubscribeWorld: (() => void) | undefined;
  let unsubscribeActions: (() => void) | undefined;
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  let multiplayerGameStarted = false;
  let hostLeft = false;
  let lastPositionWrite = 0;

  const groups = createMemo(() =>
    groupWordListOptions(mode() === "together" ? MULTIPLAYER_OPTIONS : OPTIONS),
  );
  const availableDifficulties = createMemo(() =>
    mode() === "together"
      ? GHOST_DIFFICULTIES.filter((item) => item.label !== "Easy")
      : GHOST_DIFFICULTIES,
  );
  const lv = useGameLevel(() => props.open);
  createEffect(() => {
    const list = pickAllowed(
      selected(),
      lv.listLock,
      mode() === "together" ? MULTIPLAYER_OPTIONS : OPTIONS,
    );
    if (list !== undefined) setSelected(list);
    const d = pickAllowed(difficulty(), lv.speedLock, availableDifficulties());
    if (d !== undefined) setDifficulty(d);
  });

  const multiplayerPlayers = createMemo(() =>
    Object.values(room()?.players ?? {}).sort(
      (a, b) => a.joinedAt - b.joinedAt,
    ),
  );
  const playerXOffset = (uid: string): number => {
    if (uid === getAuthenticatedUser()?.uid) return 0;
    const teammates = multiplayerPlayers().filter(
      (player) => player.uid !== getAuthenticatedUser()?.uid,
    );
    const index = teammates.findIndex((player) => player.uid === uid);
    const offsets = [-28, 28, -52, 52, -76, 76, 100];
    return offsets[index] ?? 0;
  };

  const startGame = async (
    wordsOverride?: string[],
    multiplayerDifficulty?: GameDifficulty,
    multiplayerRole?: "host" | "guest",
    multiplayerMaxWave?: 5 | 10,
    dailyRun?: DailyPlan,
  ): Promise<void> => {
    const easyDiff = GHOST_DIFFICULTIES[0] as GameDifficulty;
    const onClose = props.onClose;
    const onResult = props.onResult;
    const multiplayerCode = roomCode();
    setResult(null);
    setDailyNote(undefined);
    setPhase("loading");
    const words =
      wordsOverride ??
      (dailyRun !== undefined
        ? await getDailyWords(dailyRun)
        : await selected().getWords());
    setPhase("playing");
    await Promise.resolve();
    if (containerRef === undefined) return;
    const usedDifficulty =
      multiplayerDifficulty ??
      (dailyRun !== undefined
        ? (GHOST_DIFFICULTIES[1] as GameDifficulty)
        : wordsOverride !== undefined
          ? easyDiff
          : difficulty());
    const usedGroup = dailyRun?.group ?? selected().group;
    const gradeOneLesson =
      wordsOverride !== undefined && getStudentGrade() === 1;
    game = await createGhostHunterGame(
      containerRef,
      words,
      usedDifficulty,
      multiplayerRole !== undefined
        ? (multiplayerMaxWave ?? 5)
        : dailyRun !== undefined
          ? DAILY_WAVES
          : wordsOverride !== undefined
            ? LESSON_CHECKPOINT_MAX_WAVE
            : 0,
      multiplayerRole,
      gradeOneLesson,
      dailyRun === undefined ? undefined : { seed: dailyRun.seed },
    );
    game.events.on(
      "game-result",
      (data: { score: number; wave: number; cleared?: boolean }) => {
        if (multiplayerCode === undefined) {
          onResult?.(
            data.score,
            data.wave,
            usedDifficulty.label,
            usedGroup,
            data.cleared,
          );
          if (dailyRun !== undefined && data.score > 0) {
            submitDailyScore(dailyRun.day, data.score)
              .then((best) =>
                setDailyNote(
                  best
                    ? "🏆 New best for your class today!"
                    : "🗓️ Daily haunting score sent!",
                ),
              )
              .catch(() => undefined);
          }
          return;
        }
        void markGhostPlayerFinished(multiplayerCode, data.wave);
      },
    );
    game.events.on("ui-wave", (wave: number) => {
      game?.registry.set("multiplayerWave", wave);
    });
    if (multiplayerCode !== undefined) {
      game.events.on("multiplayer-world-out", (world: GhostWorld) => {
        void publishGhostWorld(multiplayerCode, world);
      });
      game.events.on("multiplayer-word-action", (word: string) => {
        void submitGhostAction(multiplayerCode, word);
      });
      game.events.on(
        "multiplayer-player-award",
        (award: { uid?: string; points: number; wave: number }) => {
          const uid = award.uid ?? getAuthenticatedUser()?.uid;
          if (uid !== undefined) {
            void awardGhostPlayer(
              multiplayerCode,
              uid,
              award.points,
              award.wave,
            );
          }
        },
      );
      if (multiplayerRole === "host") {
        unsubscribeActions = subscribeGhostActions(
          multiplayerCode,
          (action: GhostAction) => {
            game?.events.emit("multiplayer-remote-action", action);
          },
        );
      } else {
        unsubscribeWorld = subscribeGhostWorld(
          multiplayerCode,
          (world: GhostWorld | null) => {
            if (world !== null) {
              game?.events.emit("multiplayer-world-snapshot", world);
            }
          },
        );
      }
    }
    game.events.on(
      "multiplayer-player-position",
      (data: { position: number; facing: "left" | "right" }) => {
        setLocalPlayerPosition(data.position);
        if (
          multiplayerCode === undefined ||
          Date.now() - lastPositionWrite < 250
        ) {
          return;
        }
        lastPositionWrite = Date.now();
        void updateGhostPlayerPosition(
          multiplayerCode,
          data.position,
          data.facing,
        );
      },
    );
    game.events.on("game-over-screen", (d: GhostEnd) => {
      setResult({
        view: toView(d),
        multiplayer: multiplayerCode !== undefined,
        practice: d.report?.hardest ?? [],
      });
    });
    game.events.on("exit-game", () => {
      onClose();
    });
  };

  const playAgain = (): void => {
    setResult(null);
    setDailyNote(undefined);
    const over = game?.scene.getScene("GameOver") as GameOverScene | null;
    over?.playAgain();
  };

  const cleanup = (): void => {
    if (game !== null) {
      game.destroy(true);
      game = null;
    }
    setLocalPlayerPosition(0.5);
    setResult(null);
    setPhase("pick");
  };

  const disconnectRoom = async (): Promise<void> => {
    const code = roomCode();
    unsubscribeRoom?.();
    unsubscribeWorld?.();
    unsubscribeActions?.();
    unsubscribeRoom = undefined;
    unsubscribeWorld = undefined;
    unsubscribeActions = undefined;
    if (startTimer !== undefined) clearTimeout(startTimer);
    startTimer = undefined;
    setRoom(undefined);
    setRoomCode(undefined);
    multiplayerGameStarted = false;
    if (code !== undefined) await leaveGhostRoom(code).catch(() => undefined);
  };

  const watchRoom = (code: string): void => {
    unsubscribeRoom?.();
    hostLeft = false;
    setRoomCode(code);
    setPhase("lobby");
    unsubscribeRoom = subscribeGhostRoom(code, (next) => {
      if (next === null) {
        setRoom(undefined);
        setRoomCode(undefined);
        setPhase("pick");
        showErrorNotification("The multiplayer room was closed");
        return;
      }
      setRoom(next);
      if (hostLeft) return;
      // The host runs the shared ghosts; if they drop mid-game the world
      // freezes for everyone else, so end it for the guests instead.
      if (
        multiplayerGameStarted &&
        next.status === "playing" &&
        next.hostUid !== getAuthenticatedUser()?.uid &&
        next.players[next.hostUid]?.online === false
      ) {
        hostLeft = true;
        if (game !== null) {
          game.destroy(true);
          game = null;
        }
        setResult(null);
        setPhase("results");
        showErrorNotification("The host left, so the game ended");
        return;
      }
      if (next.status === "countdown" && next.startAt !== undefined) {
        if (startTimer !== undefined) clearTimeout(startTimer);
        const delay = Math.max(0, next.startAt - Date.now());
        startTimer = setTimeout(() => {
          if (next.hostUid === getAuthenticatedUser()?.uid) {
            void markGhostRoomPlaying(code);
          }
        }, delay);
      }
      if (next.status === "playing" && !multiplayerGameStarted) {
        multiplayerGameStarted = true;
        const selectedDifficulty =
          GHOST_DIFFICULTIES.find((d) => d.label === next.difficultyLabel) ??
          (GHOST_DIFFICULTIES[0] as GameDifficulty);
        const role =
          next.hostUid === getAuthenticatedUser()?.uid ? "host" : "guest";
        untrack(() => {
          void startGame(
            next.words,
            selectedDifficulty,
            role,
            next.maxWave ?? 5,
          );
        });
      }
      if (next.status === "finished") {
        if (game !== null) {
          game.destroy(true);
          game = null;
        }
        setPhase("results");
      }
    });
  };

  const createRoom = async (): Promise<void> => {
    if (props.multiplayerUnlocked !== true) {
      showErrorNotification("Unlock All keys to play together");
      return;
    }
    setRoomBusy(true);
    try {
      const words = await selected().getWords();
      const code = await createGhostRoom({
        difficultyLabel: difficulty().label,
        maxWave: maxWave(),
        wordListLabel: selected().label,
        wordListId: selected().id,
        words,
      });
      watchRoom(code);
    } catch (error) {
      showErrorNotification("Could not create multiplayer room", { error });
    } finally {
      setRoomBusy(false);
    }
  };

  const joinRoom = async (): Promise<void> => {
    if (!/^\d{6}$/.test(joinCode())) {
      showErrorNotification("Enter the 6-digit room code");
      return;
    }
    setRoomBusy(true);
    try {
      watchRoom(await joinGhostRoom(joinCode(), lv.roomLock));
    } catch (error) {
      showErrorNotification("Could not join multiplayer room", { error });
    } finally {
      setRoomBusy(false);
    }
  };

  createEffect(() => {
    if (!props.open) {
      cleanup();
      void disconnectRoom();
      return;
    }
    setMode(
      props.initialMode === "together" && props.multiplayerUnlocked === true
        ? "together"
        : "solo",
    );
    const words = props.lessonWords;
    if (words !== undefined) {
      void startGame(words);
    }
  });

  onCleanup(() => {
    cleanup();
    void disconnectRoom();
  });

  createEffect(() => {
    const current = room();
    if (
      current === undefined ||
      current.status !== "playing" ||
      current.hostUid !== getAuthenticatedUser()?.uid
    ) {
      return;
    }
    const players = Object.values(current.players ?? {}).filter(
      (p) => p.online,
    );
    if (players.length > 0 && players.every((p) => p.finished)) {
      void finishGhostRoom(current.code);
    }
  });

  const frameLayout = createMemo((): "pick" | "playing" | "compact" => {
    if (phase() === "playing") return "playing";
    if (phase() === "pick" && props.lessonWords === undefined) return "pick";
    return "compact";
  });

  const setPlayMode = (next: "solo" | "together"): void => {
    setMode(next);
    if (next === "together") {
      setSelected(MULTIPLAYER_OPTIONS[0] as WordListOption);
      if (difficulty().label === "Easy") {
        setDifficulty(GHOST_DIFFICULTIES[1] as GameDifficulty);
      }
    }
  };

  return (
    <Show when={props.open}>
      <GameModalFrame layout={frameLayout()} onClose={() => props.onClose()}>
        <Show when={phase() === "pick" && props.lessonWords === undefined}>
          <GamePickLayout
            header={
              <GameModalHeader
                title="Ghost Hunter"
                onClose={() => props.onClose()}
              />
            }
            footer={
              <Show
                when={mode() === "together"}
                fallback={
                  <GameSetupPrimaryAction
                    disabled={!lv.ready()}
                    text={daily() ? "Start daily haunting" : "Start solo game"}
                    onClick={() =>
                      void startGame(
                        undefined,
                        undefined,
                        undefined,
                        undefined,
                        daily() ? dailyPlan(dailyDay()) : undefined,
                      )
                    }
                  />
                }
              >
                <GameMultiplayerRoomFooter
                  gameId="ghost-hunter"
                  roomBusy={roomBusy()}
                  joinCode={joinCode()}
                  onJoinCodeChange={setJoinCode}
                  createDisabled={!lv.ready()}
                  onCreateRoom={() => void createRoom()}
                  onJoinRoom={() => void joinRoom()}
                />
              </Show>
            }
          >
            <GameSetupSection title="How to play" accent>
              <p class="text-em-sm leading-snug text-sub">
                {mode() === "together"
                  ? "Move ↑/↓ · face ←/→ · type the shared ghosts with your team. Everyone protects the same logs."
                  : "Move ↑/↓ · face ←/→ · type a ghost's word. Type ❄️ freeze or 🧨 tnt, then press ENTER to use it."}
              </p>
            </GameSetupSection>

            <Show when={mode() === "solo"}>
              <DailyHauntingCard
                day={dailyDay()}
                selected={daily()}
                onSelect={setDaily}
              />
            </Show>

            <Show when={mode() === "together" || !daily()}>
              <GameSetupSection title="Speed">
                <DifficultySegmented
                  options={availableDifficulties()}
                  lockedReason={lv.speedLock}
                  selectedLabel={difficulty().label}
                  onSelect={(d) => setDifficulty(d)}
                  compact
                />
              </GameSetupSection>
            </Show>

            <GameSetupMore>
              <GameSetupSection title="Play with">
                <SoloTogetherToggle
                  mode={mode()}
                  multiplayerUnlocked={props.multiplayerUnlocked === true}
                  unlockHint={MULTIPLAYER_UNLOCK_HINT_GHOST}
                  onModeChange={setPlayMode}
                />
              </GameSetupSection>
              <Show when={mode() === "together"}>
                <GameSetupSection title="Match length">
                  <div class="grid grid-cols-2 gap-2">
                    <For each={[5, 10] as const}>
                      {(waves) => (
                        <button
                          type="button"
                          class={cn(
                            "min-h-12 rounded-xl px-3 py-3 text-base font-semibold",
                            maxWave() === waves
                              ? "bg-main text-bg"
                              : "bg-bg text-sub",
                          )}
                          onClick={() => setMaxWave(waves)}
                        >
                          {waves} waves
                        </button>
                      )}
                    </For>
                  </div>
                </GameSetupSection>
              </Show>
              <Show when={mode() === "together" || !daily()}>
                <GameSetupSection title="Word list">
                  <WordListPicker
                    lockedReason={lv.listLock}
                    groups={groups()}
                    selectedId={selected().id}
                    onSelect={setSelected}
                    listClass="max-h-40 sm:max-h-52"
                  />
                </GameSetupSection>
              </Show>
            </GameSetupMore>
          </GamePickLayout>
        </Show>

        <Show when={phase() === "loading"}>
          <div class="flex items-center justify-center py-12 text-sub">
            Loading…
          </div>
        </Show>

        <Show when={phase() === "lobby"}>
          <div class="grid gap-4 p-6 pt-16">
            <div class="text-center">
              <div class="text-em-xs font-bold tracking-widest text-sub uppercase">
                room code
              </div>
              <div class="text-4xl font-bold tracking-[0.25em] text-main">
                {roomCode()}
              </div>
              <div class="mt-2 text-sm text-sub">
                {room()?.wordListLabel} · {room()?.difficultyLabel} ·{" "}
                {room()?.maxWave ?? 5} waves
              </div>
            </div>
            <div class="grid gap-2">
              <div class="font-semibold text-text">
                Players ({Object.keys(room()?.players ?? {}).length}/8)
              </div>
              <For each={Object.values(room()?.players ?? {})}>
                {(player) => (
                  <div class="flex items-center justify-between rounded bg-sub-alt px-3 py-2">
                    <span class="text-text">
                      {player.name}
                      {player.uid === room()?.hostUid ? " · host" : ""}
                    </span>
                    <span class={player.online ? "text-main" : "text-sub"}>
                      {player.online ? "ready" : "offline"}
                    </span>
                  </div>
                )}
              </For>
            </div>
            <InviteClassmates
              gameId="ghost-hunter"
              code={roomCode()}
              show={
                room()?.hostUid === getAuthenticatedUser()?.uid &&
                room()?.status !== "countdown"
              }
            />
            <Show
              when={room()?.status === "countdown"}
              fallback={
                <Show
                  when={room()?.hostUid === getAuthenticatedUser()?.uid}
                  fallback={
                    <div class="text-center text-sub">
                      Waiting for the host to start…
                    </div>
                  }
                >
                  <GameSetupPrimaryAction
                    text="Start team game"
                    disabled={Object.keys(room()?.players ?? {}).length < 2}
                    onClick={() => {
                      const code = roomCode();
                      if (code !== undefined) void startGhostRoom(code);
                    }}
                  />
                </Show>
              }
            >
              <div class="text-center text-xl font-bold text-main">
                Get ready…
              </div>
            </Show>
          </div>
        </Show>

        <Show when={phase() === "playing"}>
          <Show when={roomCode() !== undefined}>
            <div class="pointer-events-none absolute top-3 left-16 z-20 rounded bg-bg/90 px-3 py-2 text-em-xs shadow">
              <div class="font-bold text-main">Team room {roomCode()}</div>
              <For each={Object.values(room()?.players ?? {})}>
                {(player) => (
                  <div class="flex min-w-44 justify-between gap-4 text-sub">
                    <span class="max-w-28 truncate">{player.name}</span>
                    <span>{player.score}</span>
                  </div>
                )}
              </For>
            </div>
          </Show>
          <div class="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            <Show
              when={roomCode() === undefined && getAuthenticatedUser()?.uid}
            >
              {(uid) => (
                <div
                  class="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-[top] duration-100 ease-linear"
                  style={{
                    left: "50%",
                    top: `calc(68% + ${28 + localPlayerPosition() * 130}px)`,
                  }}
                >
                  <div class="relative z-10 h-8 w-8 overflow-hidden rounded-full bg-sub-alt ring-2 ring-main">
                    <UserAvatar uid={uid()} class="h-8 w-8" />
                  </div>
                </div>
              )}
            </Show>
            <For each={multiplayerPlayers()}>
              {(player) => (
                <div
                  class="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-[top] duration-200 ease-linear"
                  style={{
                    left: `calc(50% + ${playerXOffset(player.uid)}px)`,
                    top: `calc(68% + ${
                      28 +
                      (player.uid === getAuthenticatedUser()?.uid
                        ? localPlayerPosition()
                        : (player.position ?? 0.5)) *
                        130
                    }px)`,
                  }}
                >
                  <div class="relative z-10 h-8 w-8 overflow-hidden rounded-full bg-sub-alt ring-2 ring-main">
                    <UserAvatar uid={player.uid} class="h-8 w-8" />
                  </div>
                  <Show when={player.uid !== getAuthenticatedUser()?.uid}>
                    <div
                      class="-mt-1 h-7 w-5 rounded bg-main opacity-80"
                      style={{
                        transform:
                          player.facing === "left" ? "scaleX(-1)" : "scaleX(1)",
                      }}
                    ></div>
                    <span class="mt-0.5 max-w-20 truncate rounded bg-bg/80 px-1 text-[10px] text-text">
                      {player.name}
                    </span>
                  </Show>
                </div>
              )}
            </For>
          </div>
          <div
            ref={(el) => {
              containerRef = el;
            }}
            class="h-full w-full"
          ></div>
          <Show when={result()}>
            {(r) => (
              <GameResultOverlay
                result={r().view}
                onPlayAgain={r().multiplayer ? undefined : playAgain}
                note={r().multiplayer ? "Waiting for your team…" : dailyNote()}
                onExit={() => props.onClose()}
                extra={<PracticeWords words={r().practice} />}
              />
            )}
          </Show>
        </Show>

        <Show when={phase() === "results"}>
          <div class="grid gap-4 p-6 pt-16">
            <div class="text-center text-2xl font-bold text-main">
              Team game complete!
            </div>
            <div class="grid gap-2">
              <For
                each={Object.values(room()?.players ?? {}).sort(
                  (a, b) => b.score - a.score,
                )}
              >
                {(player, index) => (
                  <div class="flex items-center gap-3 rounded bg-sub-alt px-3 py-2">
                    <span class="w-6 font-bold text-main">{index() + 1}</span>
                    <span class="min-w-0 flex-1 truncate text-text">
                      {player.name}
                    </span>
                    <span class="font-bold text-text">{player.score}</span>
                    <span class="text-em-xs text-sub">wave {player.wave}</span>
                  </div>
                )}
              </For>
            </div>
            <GameSetupPrimaryAction
              text="Back to lessons"
              showArrow={false}
              onClick={() => props.onClose()}
            />
          </div>
        </Show>
      </GameModalFrame>
    </Show>
  );
}
