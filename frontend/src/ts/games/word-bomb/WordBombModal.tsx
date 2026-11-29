import {
  createEffect,
  createSignal,
  For,
  JSXElement,
  on,
  onCleanup,
  Show,
  untrack,
} from "solid-js";

import { UserAvatar } from "../../components/common/UserAvatar";
import { getAuthenticatedUser } from "../../firebase";
import { showErrorNotification } from "../../states/notifications";
import { getSnapshot } from "../../states/snapshot";
import { ArcadeShop } from "../components/ArcadeShop";
import { DifficultySegmented } from "../components/DifficultySegmented";
import { GameHowTo } from "../components/GameHowTo";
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
import { InviteClassmates } from "../components/InviteClassmates";
import { SoloTogetherToggle } from "../components/SoloTogetherToggle";
import { StreakOutcome, StreakResult } from "../components/StreakResult";
import { StreakSetup } from "../components/StreakSetup";
import { claimMiniGameReward, MiniGameClaim } from "../mini/mini-game-reward";
import { sfx } from "../mini/mini-sounds";
import { useArcade } from "../shared/arcade-store";
import { createPickGuard, useGameLevel } from "../use-game-level";
import {
  boomBomb,
  BombRoom,
  createBombRoom,
  finishBombRoom,
  joinBombRoom,
  leaveBombRoom,
  passBomb,
  serverNow,
  shareTyping,
  startBombRoom,
  subscribeBombRoom,
  syncServerClock,
} from "./bomb-multiplayer";
import {
  applyBoom,
  applyPass,
  BOMB_BOTS,
  BOMB_DIFFICULTIES,
  BombDifficulty,
  bombDifficultyFor,
  bombPlace,
  bombScore,
  BombState,
  bombStars,
  BOOM_PAUSE_MS,
  botPassMs,
  CHAMPION_STREAK,
  afterChampion,
  championBomb,
  championReady,
  explodeAt,
  nextStreak,
  streakTitle,
  PASS_GRACE_MS,
  MAX_BOMB_PLAYERS,
  newBombMatch,
} from "./bomb-rules";
import { bombStreakFor, loadBombStreaks, saveBombStreak } from "./bomb-streaks";
import { BombSeat, WordBomb } from "./WordBomb";

type Phase = "pick" | "lobby" | "playing" | "result";

const ME = "me";
const BOT_COUNTS = [
  { label: "1 Tappy", count: 1 },
  { label: "2 Tappys", count: 2 },
  { label: "3 Tappys", count: 3 },
];

const ordinal = (n: number): string =>
  n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;

const claimNote = (c: MiniGameClaim | "pending"): string | undefined => {
  if (c === "pending") return "Adding coins…";
  if (c.kind === "coins") return `🪙 +${c.coins} coins!`;
  if (c.kind === "capped") return "You've earned today's coins for this game.";
  if (c.kind === "signedOut") return "Sign in to earn coins.";
  if (c.kind === "error") return "Couldn't add coins - check your connection.";
  return undefined;
};

export function WordBombModal(props: {
  open: boolean;
  initialMode?: "solo" | "together";
  onClose: () => void;
  onResult?: (score: number) => void;
}): JSXElement {
  const [phase, setPhase] = createSignal<Phase>("pick");
  const [mode, setMode] = createSignal<"solo" | "together">("solo");
  const [difficulty, setDifficulty] = createSignal<BombDifficulty>(
    BOMB_DIFFICULTIES[0] as BombDifficulty,
  );
  const lv = useGameLevel(() => props.open);
  createPickGuard(
    difficulty,
    (d) => setDifficulty(() => d),
    lv.wordsLock,
    () => BOMB_DIFFICULTIES,
  );
  const [botCount, setBotCount] = createSignal(
    BOT_COUNTS[1] as (typeof BOT_COUNTS)[number],
  );
  const [now, setNow] = createSignal(Date.now());
  const [result, setResult] = createSignal<GameResultView | null>(null);
  const [claim, setClaim] = createSignal<MiniGameClaim | "pending">("pending");
  const arcade = useArcade(() => props.open);

  // solo win streaks + Champion Tappy (this device only)
  const [streaks, setStreaks] = createSignal(loadBombStreaks());
  const [championPick, setChampionPick] = createSignal(false);
  const [championMatch, setChampionMatch] = createSignal(false);
  const [streakOutcome, setStreakOutcome] = createSignal<StreakOutcome | null>(
    null,
  );
  const streak = (): ReturnType<typeof bombStreakFor> =>
    bombStreakFor(streaks(), difficulty().label);
  const canChampion = (): boolean => championReady(streak());
  /** bots' speed: Champion Tappy is quicker, words and fuses stay the same */
  const botDifficulty = (): BombDifficulty =>
    championMatch() ? championBomb(difficulty()) : difficulty();
  let resultTimer: ReturnType<typeof setTimeout> | undefined;

  // solo
  const [soloGame, setSoloGame] = createSignal<BombState | null>(null);
  /** the bot holding the bomb: when it started "typing" and how long it takes */
  const [botPlan, setBotPlan] = createSignal<{
    seq: number;
    startAt: number;
    ms: number;
  } | null>(null);
  let botTimer: ReturnType<typeof setTimeout> | undefined;

  // together
  const [roomBusy, setRoomBusy] = createSignal(false);
  const [joinCode, setJoinCode] = createSignal("");
  const [roomCode, setRoomCode] = createSignal<string>();
  const [room, setRoom] = createSignal<BombRoom | null>(null);
  let unsubscribeRoom: (() => void) | undefined;
  let reportedSeq = 0;

  const uid = (): string | undefined => getAuthenticatedUser()?.uid;
  const myName = (): string => getSnapshot()?.name ?? "You";
  const myId = (): string => (mode() === "solo" ? ME : (uid() ?? ME));
  const clock = (): number =>
    mode() === "together" ? serverNow() : Date.now();

  createEffect(() => {
    if (phase() !== "playing") return;
    const t = setInterval(() => setNow(clock()), 50);
    onCleanup(() => clearInterval(t));
  });

  const finishMatch = (g: BombState, me: string): void => {
    if (untrack(phase) !== "playing" || resultTimer !== undefined) return;
    const score = bombScore(g, me);
    const place = bombPlace(g, me);
    if (place === 1) sfx.finish();
    const champ = untrack(championMatch);
    setStreakOutcome(
      untrack(mode) === "solo"
        ? untrack(() => recordStreak(place === 1))
        : null,
    );
    // score and coins now: a Back tap during the pause used to cancel them
    props.onResult?.(score);
    setClaim("pending");
    void claimMiniGameReward("word-bomb", score, {
      level: untrack(room)?.difficultyLabel ?? untrack(difficulty).label,
    }).then(setClaim);
    resultTimer = setTimeout(() => {
      resultTimer = undefined;
      setResult({
        headline:
          place === 1
            ? champ
              ? "You beat Champion Tappy! 👑"
              : "You win! 💣"
            : `You came ${ordinal(place)}!`,
        score,
        stars: bombStars(g, me),
        stats: [
          { label: "place", value: `${ordinal(place)} of ${g.order.length}` },
          { label: "bombs passed", value: String(g.totalPasses[me] ?? 0) },
        ],
      });
      setPhase("result");
    }, BOOM_PAUSE_MS);
  };

  const playSounds = (
    prev: BombState | null | undefined,
    g: BombState,
    me: string,
  ): void => {
    if (prev === null || prev === undefined || prev.seq === g.seq) return;
    if (g.lastBoom !== undefined && g.lastBoom.at !== prev.lastBoom?.at) {
      sfx.boom();
      if (g.lastBoom.id === me) setTimeout(() => sfx.bad(), 300);
    } else if (g.holder === me) {
      sfx.pop(); // here it comes!
    }
  };

  // ---------------- solo vs Tappy bots ----------------
  const recordStreak = (won: boolean): StreakOutcome => {
    const label = difficulty().label;
    const before = streak();
    const champion = championMatch();
    const after = champion
      ? afterChampion(before, won)
      : nextStreak(before, won);
    setStreaks(saveBombStreak(label, after));
    return {
      streak: after,
      before: before.cur,
      won,
      champion,
      ...(!champion && won ? { title: streakTitle(after.cur) } : {}),
    };
  };

  const setSolo = (next: BombState): void => {
    playSounds(untrack(soloGame), next, ME);
    setSoloGame(next);
    if (next.over) finishMatch(next, ME);
  };

  // a bot has the bomb: plan its pass
  createEffect(
    on(
      () => {
        const g = soloGame();
        return g === null || mode() !== "solo" ? undefined : g.seq;
      },
      () => {
        clearTimeout(botTimer);
        setBotPlan(null);
        const g = untrack(soloGame);
        if (g === null || g.over || g.holder === ME) return;
        const startAt = Math.max(Date.now(), g.roundStartAt);
        const ms = botPassMs(botDifficulty(), g.word, Math.random);
        setBotPlan({ seq: g.seq, startAt, ms });
        botTimer = setTimeout(
          () => {
            const cur = untrack(soloGame);
            if (cur === null || cur.seq !== g.seq) return;
            const next = applyPass(
              cur,
              cur.holder,
              difficulty(),
              Date.now(),
              Math.random,
            );
            if (next !== null) setSolo(next);
          },
          startAt - Date.now() + ms,
        );
      },
    ),
  );
  // the fuse ran out
  createEffect(() => {
    const g = soloGame();
    if (mode() !== "solo" || g === null || g.over) return;
    if (now() >= explodeAt(g)) {
      const next = untrack(() =>
        applyBoom(g, difficulty(), Date.now(), Math.random),
      );
      if (next !== null) untrack(() => setSolo(next));
    }
  });
  onCleanup(() => {
    clearTimeout(botTimer);
    clearTimeout(resultTimer);
  });

  const startSolo = (champion = championPick() && canChampion()): void => {
    clearTimeout(resultTimer);
    resultTimer = undefined;
    setResult(null);
    setStreakOutcome(null);
    setChampionMatch(champion);
    const order = [
      ME,
      ...BOMB_BOTS.slice(0, botCount().count).map((b) => b.id),
    ];
    setSoloGame(newBombMatch(order, difficulty(), Date.now(), Math.random));
    setNow(Date.now());
    setPhase("playing");
  };

  const passSolo = (): void => {
    const cur = soloGame();
    if (cur === null) return;
    const next = applyPass(cur, ME, difficulty(), Date.now(), Math.random);
    if (next !== null) setSolo(next);
  };

  /** The bot's letters appearing as it "types". */
  const botTyped = (): string => {
    const g = soloGame();
    const plan = botPlan();
    if (g === null || plan === null || plan.seq !== g.seq) return "";
    const frac = Math.max(0, (now() - plan.startAt) / plan.ms);
    return g.word.slice(0, Math.floor(frac * g.word.length));
  };

  // ---------------- together ----------------
  const watchRoom = (code: string): void => {
    unsubscribeRoom?.();
    reportedSeq = 0;
    setRoomCode(code);
    setPhase("lobby");
    void syncServerClock();
    unsubscribeRoom = subscribeBombRoom(code, (next) =>
      untrack(() => onRoom(code, next)),
    );
  };

  const onRoom = (code: string, next: BombRoom | null): void => {
    if (next === null) {
      setRoom(null);
      setRoomCode(undefined);
      if (untrack(phase) !== "result") {
        setPhase("pick");
        showErrorNotification("The Word Bomb room was closed");
      }
      return;
    }
    const prev = untrack(room);
    setRoom(next);
    const g = next.game;
    if (next.status !== "playing" || g === undefined) return;
    if (untrack(phase) === "lobby") {
      if (!g.order.includes(uid() ?? "")) {
        // joined too late to get a seat
        showErrorNotification("That game started without you");
        void leaveRoom();
        setPhase("pick");
        return;
      }
      setNow(serverNow());
      setPhase("playing");
    }
    playSounds(prev?.game, g, uid() ?? "");
    if (g.over) {
      finishMatch(g, uid() ?? "");
      if (next.hostUid === uid()) void finishBombRoom(code);
    }
  };

  // anyone reports the boom when the fuse runs out
  createEffect(() => {
    const r = room();
    const g = r?.game;
    if (mode() !== "together" || r === null || g === undefined || g.over) {
      return;
    }
    if (reportedSeq === g.seq) return;
    if (now() >= explodeAt(g) + PASS_GRACE_MS + 150) {
      reportedSeq = g.seq;
      void boomBomb(r, g);
    }
  });

  const passTogether = async (): Promise<boolean> => {
    const r = room();
    const g = r?.game;
    const me = uid();
    if (r === null || g === undefined || me === undefined) return false;
    return passBomb(r, g, me).catch(() => false);
  };

  const passNow = async (): Promise<boolean> => {
    if (mode() === "solo") {
      passSolo();
      return true;
    }
    return passTogether();
  };

  const shareMyTyping = (text: string): void => {
    const r = room();
    const g = r?.game;
    if (mode() !== "together" || r === null || g === undefined) return;
    // the bomb may have moved on already - then the write is refused; fine
    void shareTyping(r.code, g.seq, text).catch(() => undefined);
  };

  const holderTyped = (): string => {
    if (mode() === "solo") return botTyped();
    const r = room();
    const g = r?.game;
    if (g === undefined || r?.typing?.seq !== g.seq) return "";
    const text = r.typing.text;
    return g.word.startsWith(text) ? text : "";
  };

  const createRoom = async (): Promise<void> => {
    setRoomBusy(true);
    try {
      watchRoom(await createBombRoom(difficulty().label));
    } catch (e) {
      showErrorNotification("Could not create a room", { error: e });
    } finally {
      setRoomBusy(false);
    }
  };

  const joinRoom = async (): Promise<void> => {
    setRoomBusy(true);
    try {
      watchRoom(await joinBombRoom(joinCode(), lv.roomLock));
    } catch (e) {
      showErrorNotification("Could not join", { error: e });
    } finally {
      setRoomBusy(false);
    }
  };

  const leaveRoom = async (): Promise<void> => {
    const code = roomCode();
    unsubscribeRoom?.();
    unsubscribeRoom = undefined;
    setRoom(null);
    setRoomCode(undefined);
    if (code !== undefined) await leaveBombRoom(code).catch(() => undefined);
  };

  const reset = (): void => {
    clearTimeout(botTimer);
    clearTimeout(resultTimer);
    resultTimer = undefined;
    setSoloGame(null);
    setBotPlan(null);
    setResult(null);
    setPhase("pick");
    void leaveRoom();
  };
  createEffect(() => {
    if (!props.open) {
      untrack(reset);
    } else {
      setMode(props.initialMode ?? "solo");
      setStreaks(loadBombStreaks());
    }
  });
  onCleanup(() => void leaveRoom());

  const lobbyPlayers = (): BombRoom["players"][string][] =>
    Object.values(room()?.players ?? {}).sort(
      (a, b) => a.joinedAt - b.joinedAt,
    );

  const seats = (): Record<string, BombSeat> => {
    if (mode() === "solo") {
      return {
        [ME]: { name: myName(), uid: uid() },
        ...Object.fromEntries(
          BOMB_BOTS.map((b) => [
            b.id,
            {
              name:
                championMatch() && b.id === "bot-tappy"
                  ? "Champion Tappy"
                  : b.name,
              isBot: true,
            },
          ]),
        ),
      };
    }
    return Object.fromEntries(
      Object.values(room()?.players ?? {}).map((p) => [
        p.uid,
        { name: p.name, uid: p.uid },
      ]),
    );
  };

  return (
    <Show when={props.open}>
      <GameModalFrame
        layout={
          phase() === "playing" || phase() === "result" ? "playing" : "pick"
        }
        needsKeyboard={false}
        onClose={() => props.onClose()}
      >
        <Show when={phase() === "pick"}>
          <GamePickLayout
            header={
              <GameModalHeader
                title="Word Bomb"
                onClose={() => props.onClose()}
              />
            }
            footer={
              <Show
                when={mode() === "together"}
                fallback={
                  <GameSetupPrimaryAction
                    disabled={!lv.ready()}
                    text={
                      championPick() && canChampion()
                        ? "Play Champion Tappy 👑"
                        : "Play Tappy"
                    }
                    onClick={() => startSolo()}
                  />
                }
              >
                <GameMultiplayerRoomFooter
                  gameId="word-bomb"
                  roomBusy={roomBusy()}
                  joinCode={joinCode()}
                  onJoinCodeChange={setJoinCode}
                  createDisabled={!lv.ready()}
                  onCreateRoom={() => void createRoom()}
                  onJoinRoom={() => void joinRoom()}
                  createLabel="Create a room for friends"
                />
              </Show>
            }
          >
            <GameHowTo
              tips={[
                "💣 Type the word to pass the bomb",
                "💥 Holding it at BOOM loses a ❤️",
              ]}
            >
              <ul class="grid gap-2 font-kid text-base text-text">
                <li>💣 A bomb is passed around the circle.</li>
                <li>
                  ⌨️ When you have it, type the word to pass it on - fast!
                </li>
                <li>🤫 Nobody knows when it will blow up...</li>
                <li>💥 Holding it when it goes BOOM? You lose a ❤️.</li>
                <li>🏆 Last player with hearts left wins!</li>
              </ul>
            </GameHowTo>
            <GameSetupSection title="Play with">
              <SoloTogetherToggle
                mode={mode()}
                multiplayerUnlocked={true}
                unlockHint=""
                onModeChange={setMode}
                soloLabel="vs Tappy"
                togetherLabel={`friends (up to ${MAX_BOMB_PLAYERS})`}
              />
            </GameSetupSection>
            <Show when={mode() === "solo"}>
              <GameSetupSection title="How many Tappys?">
                <DifficultySegmented
                  options={BOT_COUNTS}
                  selectedLabel={botCount().label}
                  onSelect={(b) => setBotCount(() => b)}
                />
              </GameSetupSection>
            </Show>
            <GameSetupSection title="Words">
              <DifficultySegmented
                options={BOMB_DIFFICULTIES}
                lockedReason={lv.wordsLock}
                selectedLabel={difficulty().label}
                onSelect={(d) => setDifficulty(() => d)}
              />
            </GameSetupSection>
            <Show when={mode() === "solo"}>
              <StreakSetup
                streak={streak()}
                needed={CHAMPION_STREAK}
                champion={championPick() && canChampion()}
                onChampion={setChampionPick}
              />
            </Show>
            <GameSetupMore>
              <GameSetupSection title="Shop">
                <ArcadeShop
                  game="bomb"
                  arcade={arcade}
                  groupDone={lv.groupDone}
                  classicName="Classic Bomb"
                  classicEmoji="💣"
                />
              </GameSetupSection>
            </GameSetupMore>
          </GamePickLayout>
        </Show>

        <Show when={phase() === "lobby"}>
          <div class="grid min-h-0 gap-4 overflow-y-auto p-6 pt-12 font-kid">
            <div class="text-center">
              <div class="text-sm font-bold tracking-widest text-sub uppercase">
                Room code - tell your friends!
              </div>
              <div class="text-5xl font-bold tracking-[0.25em] text-main">
                {roomCode()}
              </div>
              <div class="mt-2 text-sm text-sub">
                💣 {bombDifficultyFor(room()?.difficultyLabel ?? "").label}{" "}
                words · {lobbyPlayers().length}/{MAX_BOMB_PLAYERS} players
              </div>
            </div>
            <For each={lobbyPlayers()}>
              {(player) => (
                <div class="flex items-center gap-3 rounded-xl bg-sub-alt px-3 py-2">
                  <UserAvatar uid={player.uid} class="h-9 w-9" />
                  <span class="flex-1 truncate text-lg font-bold text-text">
                    {player.name}
                    {player.uid === room()?.hostUid ? " · host" : ""}
                  </span>
                  <span class={player.online ? "text-main" : "text-sub"}>
                    {player.online ? "ready" : "offline"}
                  </span>
                </div>
              )}
            </For>
            <Show when={lobbyPlayers().length < 2}>
              <div class="text-center text-sub">
                Waiting for friends to join…
              </div>
            </Show>
            <InviteClassmates
              gameId="word-bomb"
              code={roomCode()}
              show={room()?.hostUid === uid()}
            />
            <Show
              when={room()?.hostUid === uid()}
              fallback={
                <div class="text-center text-sub">
                  Waiting for the host to start…
                </div>
              }
            >
              <GameSetupPrimaryAction
                text="Start game"
                disabled={lobbyPlayers().filter((p) => p.online).length < 2}
                onClick={() => {
                  const r = room();
                  if (r !== null) void startBombRoom(r);
                }}
              />
            </Show>
            <button
              type="button"
              class="text-center text-sm text-sub underline"
              onClick={() => {
                void leaveRoom();
                setPhase("pick");
              }}
            >
              Leave room
            </button>
          </div>
        </Show>

        <Show when={phase() === "playing" || phase() === "result"}>
          <Show
            when={mode() === "solo" ? soloGame() : room()?.game}
            keyed={false}
          >
            {(g) => (
              <WordBomb
                game={g()}
                now={now()}
                myId={myId()}
                seats={seats()}
                holderTyped={holderTyped()}
                onPass={passNow}
                onTyping={shareMyTyping}
                look={arcade.look("bomb")}
              />
            )}
          </Show>
          <Show when={result()}>
            {(r) => (
              <GameResultOverlay
                result={r()}
                note={claimNote(claim())}
                onPlayAgain={mode() === "solo" ? () => startSolo() : undefined}
                extra={
                  <Show when={streakOutcome()}>
                    {(o) => (
                      <StreakResult
                        outcome={o()}
                        canChallenge={!championMatch() && canChampion()}
                        onChallenge={() => {
                          setChampionPick(true);
                          startSolo(true);
                        }}
                      />
                    )}
                  </Show>
                }
                onExit={() => props.onClose()}
              />
            )}
          </Show>
        </Show>
      </GameModalFrame>
    </Show>
  );
}
