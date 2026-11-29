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

import { UserAvatar } from "../../components/common/UserAvatar";
import { getAuthenticatedUser } from "../../firebase";
import { showErrorNotification } from "../../states/notifications";
import { getSnapshot } from "../../states/snapshot";
import { DailyClassBoard } from "../components/DailyClassBoard";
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
import { groupWordListOptions } from "../components/groupWordListOptions";
import { InviteClassmates } from "../components/InviteClassmates";
import { PracticeWords } from "../components/PracticeWords";
import { SoloTogetherToggle } from "../components/SoloTogetherToggle";
import { WordListPicker } from "../components/WordListPicker";
import { dailyDay } from "../ghost-hunter/daily-haunting";
import { claimMiniGameReward, MiniGameClaim } from "../mini/mini-game-reward";
import { sfx } from "../mini/mini-sounds";
import { submitDailyBest } from "../shared/daily-board";
import { TypingTracker } from "../shared/typing-report";
import { createPickGuard, useGameLevel } from "../use-game-level";
import {
  getWordListOptions,
  WordListOption,
} from "../word-defender/systems/vocab-pool";
import {
  createDigRoom,
  createProgressWriter,
  DIG_REACTIONS,
  rematchDigRoom,
  sendDigReaction,
  digDifficultyFor,
  digEndsAt,
  DigRoom,
  digServerNow,
  finishDigRoom,
  FINISH_GRACE_MS,
  joinDigRoom,
  leaveDigRoom,
  MAX_DIGGERS,
  START_COUNTDOWN_MS,
  startDigRoom,
  subscribeDigRoom,
  syncDigClock,
} from "./dig-multiplayer";
import {
  botBlockDelay,
  buildShaft,
  DIG_DEPTH,
  DIG_DIFFICULTIES,
  DIG_TIME_MS,
  DigBlock,
  DigDifficulty,
  digScore,
  digStars,
  rankDiggers,
  dailyDigPlan,
  EXPLORE_TIME_MS,
  GEMS,
  gemsAt,
  gemsByKind,
  WorldId,
  WORLDS,
  worldById,
} from "./dig-rules";
import { GemBook } from "./GemBook";
import { DigLane, GemDig } from "./GemDig";

const OPTIONS = getWordListOptions();
const GROUPS = groupWordListOptions(OPTIONS);

type Phase = "pick" | "loading" | "lobby" | "playing" | "result";
type Progress = { depth: number; gems: number; finishedMs?: number };

const claimNote = (c: MiniGameClaim | "pending"): string | undefined => {
  if (c === "pending") return "Adding coins…";
  if (c.kind === "coins") return `🪙 +${c.coins} coins!`;
  if (c.kind === "capped") return "You've earned today's coins for this game.";
  if (c.kind === "signedOut") return "Sign in to earn coins.";
  if (c.kind === "error") return "Couldn't add coins - check your connection.";
  return undefined;
};

const ordinal = (n: number): string =>
  n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;

export function GemDigModal(props: {
  open: boolean;
  initialMode?: "solo" | "together";
  onClose: () => void;
  onResult?: (score: number) => void;
}): JSXElement {
  const [phase, setPhase] = createSignal<Phase>("pick");
  const [mode, setMode] = createSignal<"solo" | "together">("solo");
  const [selected, setSelected] = createSignal<WordListOption>(
    OPTIONS[0] as WordListOption,
  );
  const [difficulty, setDifficulty] = createSignal<DigDifficulty>(
    DIG_DIFFICULTIES[0] as DigDifficulty,
  );
  const lv = useGameLevel(() => props.open);
  createPickGuard(selected, setSelected, lv.listLock, () => OPTIONS);
  createPickGuard(
    difficulty,
    (d) => setDifficulty(() => d),
    lv.speedLock,
    () => DIG_DIFFICULTIES,
  );
  const [now, setNow] = createSignal(Date.now());
  const [result, setResult] = createSignal<GameResultView | null>(null);
  const [claim, setClaim] = createSignal<MiniGameClaim | "pending">("pending");
  const [kind, setKind] = createSignal<"race" | "explore" | "daily">("race");
  const [world, setWorld] = createSignal<WorldId>("garden");
  const [playWorld, setPlayWorld] = createSignal<WorldId>("garden");
  const [book, setBook] = createSignal<Record<string, number>>({});
  const [practice, setPractice] = createSignal<string[]>([]);
  const [extraNote, setExtraNote] = createSignal<string>();
  const [toast, setToast] = createSignal<string>();
  let tracker = new TypingTracker();
  let lastTick = 0;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const seenReacts: Record<string, number> = {};
  const day = dailyDay();
  const daily = dailyDigPlan(day);

  // the match (both modes)
  const [shaft, setShaft] = createSignal<DigBlock[]>([]);
  const [startedAt, setStartedAt] = createSignal(0);
  const [mine, setMine] = createSignal<Progress>({ depth: 0, gems: 0 });

  // solo: Tappy digs its own copy of the shaft
  const [bot, setBot] = createSignal<Progress>({ depth: 0, gems: 0 });
  let botTimer: ReturnType<typeof setTimeout> | undefined;

  // together
  const [roomBusy, setRoomBusy] = createSignal(false);
  const [joinCode, setJoinCode] = createSignal("");
  const [roomCode, setRoomCode] = createSignal<string>();
  const [room, setRoom] = createSignal<DigRoom | null>(null);
  let unsubscribeRoom: (() => void) | undefined;
  let writer: ReturnType<typeof createProgressWriter> | undefined;

  const me = (): string | undefined => getAuthenticatedUser()?.uid;
  const myName = (): string => getSnapshot()?.name ?? "You";
  const clock = (): number =>
    mode() === "together" ? digServerNow() : Date.now();

  createEffect(() => {
    if (phase() !== "playing") return;
    lastTick = Date.now();
    const t = setInterval(() => {
      const n = Date.now();
      if (clock() >= startedAt() && untrack(phase) === "playing") {
        tracker.tick(n - lastTick);
      }
      lastTick = n;
      setNow(clock());
    }, 100);
    onCleanup(() => clearInterval(t));
  });

  const lanes = createMemo((): DigLane[] => {
    const my = mine();
    const meLane: DigLane = {
      id: me() ?? "me",
      name: myName(),
      uid: me(),
      isMe: true,
      depth: my.depth,
      gems: my.gems,
      finished: my.finishedMs !== undefined,
    };
    if (mode() === "solo" && kind() === "explore") return [meLane];
    if (mode() === "solo") {
      const b = bot();
      return [
        meLane,
        {
          id: "tappy",
          name: "Tappy",
          isBot: true,
          depth: b.depth,
          gems: b.gems,
          finished: b.finishedMs !== undefined,
        },
      ];
    }
    const others = Object.values(room()?.players ?? {})
      .filter((p) => p.uid !== me())
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map(
        (p): DigLane => ({
          id: p.uid,
          name: p.name,
          uid: p.uid,
          depth: p.depth,
          gems: p.gems,
          finished: p.finishedMs !== undefined,
          online: p.online,
        }),
      );
    return [meLane, ...others];
  });

  /** finish times for ranking, keyed by lane id */
  const finishTimes = (): Record<string, number | undefined> => {
    if (mode() === "solo") {
      return { [me() ?? "me"]: mine().finishedMs, tappy: bot().finishedMs };
    }
    const out: Record<string, number | undefined> = {};
    for (const p of Object.values(room()?.players ?? {})) {
      out[p.uid] = p.finishedMs;
    }
    out[me() ?? "me"] = mine().finishedMs;
    return out;
  };

  const endsAt = (): number => {
    const start = startedAt();
    const first = Math.min(
      ...Object.values(finishTimes()).map((f) => f ?? Infinity),
    );
    const byTime =
      start +
      (mode() === "solo" && kind() === "explore"
        ? EXPLORE_TIME_MS
        : DIG_TIME_MS);
    if (mode() === "together") {
      const r = room();
      const fromRoom = r === null ? undefined : digEndsAt(r);
      return Math.min(
        byTime,
        fromRoom ?? byTime,
        start + first + FINISH_GRACE_MS,
      );
    }
    return Math.min(byTime, start + first + FINISH_GRACE_MS);
  };

  const finishGame = (): void => {
    if (untrack(phase) !== "playing") return;
    clearTimeout(botTimer);
    writer?.stop();
    const times = finishTimes();
    const ranked = rankDiggers(
      lanes()
        .filter((l) => l.online !== false || l.depth > 0)
        .map((l) => ({ ...l, finishedMs: times[l.id] })),
    );
    const place = ranked.findIndex((l) => l.isMe === true) + 1;
    const my = mine();
    const won = place === 1 && my.depth > 0;
    const score = digScore(my.depth, my.gems, won);
    if (won) sfx.finish();
    const report = tracker.report();
    const exploring = mode() === "solo" && kind() === "explore";
    const found = gemsByKind(shaft(), my.depth);
    setPractice(report.hardest);
    setExtraNote(
      Object.keys(found).length > 0
        ? `Found: ${Object.entries(found)
            .map(([g, n]) => `${GEMS[g as keyof typeof GEMS].emoji}×${n}`)
            .join(" ")}`
        : undefined,
    );
    setResult({
      headline: exploring
        ? my.finishedMs !== undefined
          ? "Treasure found! 🧰"
          : "Nice exploring!"
        : won
          ? "You win! 💎"
          : my.finishedMs !== undefined
            ? "Treasure found!"
            : "Good digging!",
      score,
      stars: exploring
        ? digStars(my.depth, my.finishedMs !== undefined)
        : digStars(my.depth, won),
      stats: [
        { label: "blocks dug", value: `${my.depth}/${DIG_DEPTH}` },
        { label: "gems", value: String(my.gems) },
        exploring
          ? { label: "words per minute", value: String(report.wpm) }
          : { label: "place", value: `${ordinal(place)} of ${ranked.length}` },
        { label: "accuracy", value: `${report.accuracy}%` },
      ],
    });
    setPhase("result");
    props.onResult?.(score);
    setClaim("pending");
    void claimMiniGameReward("gem-dig", score, {
      gems: found,
      level:
        untrack(room)?.difficultyLabel ??
        (untrack(kind) === "daily" ? "Medium" : untrack(difficulty).label),
    }).then((c) => {
      setClaim(c);
      if (c.digGems !== undefined) setBook(c.digGems);
    });
    if (
      mode() === "solo" &&
      kind() === "daily" &&
      score > 0 &&
      me() !== undefined
    ) {
      void submitDailyBest("dailyDig", day, score)
        .then((best) => {
          if (best) {
            setExtraNote((n) =>
              `${n ?? ""} 🏆 A new best for your class today!`.trim(),
            );
          }
        })
        .catch(() => undefined);
    }
    const r = untrack(room);
    if (r !== null && r.hostUid === me()) void finishDigRoom(r.code);
  };

  // end of match: time limit, grace after the first treasure, or all done
  createEffect(() => {
    if (phase() !== "playing" || startedAt() === 0) return;
    const allDone = lanes()
      .filter((l) => l.online !== false)
      .every((l) => l.finished);
    if (now() >= endsAt() || allDone) untrack(finishGame);
  });

  const dig = (blocks = 1): void => {
    const t = clock();
    if (t < startedAt()) return;
    const cur = mine();
    if (cur.finishedMs !== undefined) return;
    const depth = Math.min(DIG_DEPTH, cur.depth + blocks);
    const next: Progress = { depth, gems: gemsAt(shaft(), depth) };
    if (depth >= DIG_DEPTH) {
      next.finishedMs = Math.max(0, t - startedAt());
      sfx.finish();
    }
    setMine(next);
    writer?.push(next);
  };

  /** Lava pushed me back up a block. */
  const pushBack = (): void => {
    const cur = mine();
    if (cur.finishedMs !== undefined || cur.depth === 0) return;
    const depth = cur.depth - 1;
    const next: Progress = { depth, gems: gemsAt(shaft(), depth) };
    setMine(next);
    writer?.push(next);
  };

  const say = (text: string): void => {
    clearTimeout(toastTimer);
    setToast(text);
    toastTimer = setTimeout(() => setToast(undefined), 2000);
  };

  // ---------------- solo vs Tappy ----------------
  const botStep = (): void => {
    const b = bot();
    if (b.finishedMs !== undefined || untrack(phase) !== "playing") return;
    const block = shaft()[b.depth];
    if (block === undefined) return;
    botTimer = setTimeout(
      () => {
        const cur = bot();
        const depth = cur.depth + 1;
        const gems = cur.gems + (block.gem ? 1 : 0);
        setBot({
          depth,
          gems,
          finishedMs: depth >= DIG_DEPTH ? Date.now() - startedAt() : undefined,
        });
        botStep();
      },
      botBlockDelay(
        kind() === "daily"
          ? (DIG_DIFFICULTIES[1] as DigDifficulty)
          : difficulty(),
        block,
        Math.random,
      ),
    );
  };

  const startSolo = async (): Promise<void> => {
    setPhase("loading");
    const isDaily = kind() === "daily";
    const option = isDaily
      ? OPTIONS.find((o) => o.id === daily.listId)
      : undefined;
    const words = await (option ?? selected()).getWords();
    clearTimeout(botTimer);
    tracker = new TypingTracker();
    const w = isDaily ? daily.world : world();
    setPlayWorld(w);
    setShaft(
      buildShaft(
        words,
        isDaily ? daily.seed : Math.floor(Math.random() * 1e9),
        isDaily ? (DIG_DIFFICULTIES[1] as DigDifficulty) : difficulty(),
        w,
      ),
    );
    setMine({ depth: 0, gems: 0 });
    setBot({ depth: 0, gems: 0 });
    setResult(null);
    const start = Date.now() + START_COUNTDOWN_MS;
    setStartedAt(start);
    setNow(Date.now());
    setPhase("playing");
    if (kind() !== "explore") {
      botTimer = setTimeout(botStep, START_COUNTDOWN_MS);
    }
  };
  onCleanup(() => clearTimeout(botTimer));

  // ---------------- together ----------------
  const watchRoom = (code: string): void => {
    unsubscribeRoom?.();
    setRoomCode(code);
    setPhase("lobby");
    void syncDigClock();
    unsubscribeRoom = subscribeDigRoom(code, (next) =>
      untrack(() => onRoom(code, next)),
    );
  };

  const onRoom = (code: string, next: DigRoom | null): void => {
    if (next === null) {
      setRoom(null);
      setRoomCode(undefined);
      if (phase() === "lobby" || phase() === "playing") {
        setPhase("pick");
        showErrorNotification("The dig room was closed");
      }
      return;
    }
    setRoom(next);
    for (const [uid, r] of Object.entries(next.react ?? {})) {
      if (r.at > (seenReacts[uid] ?? 0)) {
        const fresh = seenReacts[uid] !== undefined || Date.now() - r.at < 3000;
        seenReacts[uid] = r.at;
        const who = next.players[uid]?.name ?? "Someone";
        if (fresh && uid !== me()) say(`${who} ${r.e}`);
      }
    }
    if (
      next.status === "playing" &&
      next.startedAt !== undefined &&
      (phase() === "lobby" ||
        (phase() === "result" && next.startedAt !== startedAt()))
    ) {
      tracker = new TypingTracker();
      setPlayWorld(next.world ?? "garden");
      setShaft(
        buildShaft(
          next.words,
          next.seed,
          digDifficultyFor(next.difficultyLabel),
          next.world ?? "garden",
        ),
      );
      setMine({ depth: 0, gems: 0 });
      setResult(null);
      setStartedAt(next.startedAt);
      setNow(digServerNow());
      writer = createProgressWriter(code);
      setPhase("playing");
    }
  };

  const createRoom = async (): Promise<void> => {
    setRoomBusy(true);
    try {
      const words = await selected().getWords();
      const code = await createDigRoom({
        difficultyLabel: difficulty().label,
        wordListLabel: selected().label,
        wordListId: selected().id,
        words,
        world: world(),
      });
      watchRoom(code);
    } catch (e) {
      showErrorNotification("Could not create a room", { error: e });
    } finally {
      setRoomBusy(false);
    }
  };

  const joinRoom = async (): Promise<void> => {
    setRoomBusy(true);
    try {
      const code = await joinDigRoom(joinCode(), lv.roomLock);
      watchRoom(code);
    } catch (e) {
      showErrorNotification("Could not join", { error: e });
    } finally {
      setRoomBusy(false);
    }
  };

  const leaveRoom = async (): Promise<void> => {
    const code = roomCode();
    writer?.stop();
    writer = undefined;
    unsubscribeRoom?.();
    unsubscribeRoom = undefined;
    setRoom(null);
    setRoomCode(undefined);
    if (code !== undefined) await leaveDigRoom(code).catch(() => undefined);
  };

  const reset = (): void => {
    clearTimeout(botTimer);
    setResult(null);
    setStartedAt(0);
    setPhase("pick");
    void leaveRoom();
  };
  createEffect(() => {
    if (!props.open) {
      untrack(reset);
    } else {
      setMode(props.initialMode ?? "solo");
      // read my gem book (no coins: score 0)
      if (me() !== undefined) {
        void claimMiniGameReward("gem-dig", 0, { gems: {} }).then((c) => {
          if (c.digGems !== undefined) setBook(c.digGems);
        });
      }
    }
  });
  onCleanup(() => void leaveRoom());

  const lobbyPlayers = (): DigRoom["players"][string][] =>
    Object.values(room()?.players ?? {}).sort(
      (a, b) => a.joinedAt - b.joinedAt,
    );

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
                title="Gem Dig"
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
                      kind() === "explore"
                        ? `Explore ${worldById(world()).name}`
                        : kind() === "daily"
                          ? "Start today's dig"
                          : `Race Tappy in ${worldById(world()).name}`
                    }
                    onClick={() => void startSolo()}
                  />
                }
              >
                <GameMultiplayerRoomFooter
                  gameId="gem-dig"
                  roomBusy={roomBusy()}
                  joinCode={joinCode()}
                  onJoinCodeChange={setJoinCode}
                  createDisabled={!lv.ready()}
                  onCreateRoom={() => void createRoom()}
                  onJoinRoom={() => void joinRoom()}
                  createLabel="Create a dig room"
                />
              </Show>
            }
          >
            <GameHowTo
              tips={[
                "⛏️ Type the block's word to dig",
                "✨ Find gems",
                `🏆 First to block ${DIG_DEPTH}`,
              ]}
            >
              <ul class="grid gap-2 font-kid text-base text-text">
                <li>⛏️ Type the word on the block to dig through it.</li>
                <li>
                  ✨ Sparkles hide gems for your gem book. 🎁 Treasure blocks
                  hold two!
                </li>
                <li>
                  🪨 Stone: longer words · 🧊 Ice: type it twice · 🌋 Lava: be
                  quick!
                </li>
                <li>
                  🧰 4 clean blocks in a row earn a tool: 🧨 dynamite, 🔩 drill,
                  🔦 lantern.
                </li>
                <li>
                  🧰 First to the treasure at block {DIG_DEPTH} wins! The others
                  then get {FINISH_GRACE_MS / 1000} seconds to finish.
                </li>
              </ul>
            </GameHowTo>
            <GameSetupSection title="Play with">
              <SoloTogetherToggle
                mode={mode()}
                multiplayerUnlocked={true}
                unlockHint=""
                onModeChange={setMode}
                soloLabel="vs Tappy"
                togetherLabel={`friends (up to ${MAX_DIGGERS})`}
              />
            </GameSetupSection>
            <Show when={mode() === "solo"}>
              <div class="grid grid-cols-3 gap-2">
                <For
                  each={[
                    {
                      id: "race" as const,
                      emoji: "🏁",
                      label: "Race Tappy",
                      hint: "first to the treasure",
                    },
                    {
                      id: "explore" as const,
                      emoji: "🔎",
                      label: "Explore",
                      hint: "no rival, take your time",
                    },
                    {
                      id: "daily" as const,
                      emoji: "📅",
                      label: "Daily dig",
                      hint: "same shaft for everyone",
                    },
                  ]}
                >
                  {(b) => (
                    <button
                      type="button"
                      class={
                        kind() === b.id
                          ? "grid cursor-pointer place-items-center gap-0.5 rounded-xl border-2 border-main bg-main/15 p-2 text-center text-text"
                          : "grid cursor-pointer place-items-center gap-0.5 rounded-xl border-2 border-transparent bg-sub-alt p-2 text-center text-sub"
                      }
                      onClick={() => setKind(b.id)}
                    >
                      <span class="text-2xl">{b.emoji}</span>
                      <span class="text-sm font-bold">{b.label}</span>
                      <span class="text-xs">{b.hint}</span>
                    </button>
                  )}
                </For>
              </div>
            </Show>
            <Show
              when={mode() === "solo" && kind() === "daily"}
              fallback={
                <GameSetupSection title="Where to dig?">
                  <div class="grid grid-cols-4 gap-2">
                    <For each={WORLDS}>
                      {(w) => (
                        <button
                          type="button"
                          class={
                            world() === w.id
                              ? "grid cursor-pointer place-items-center rounded-xl border-2 border-main bg-main/15 p-2 text-center text-xs text-text"
                              : "grid cursor-pointer place-items-center rounded-xl border-2 border-transparent bg-sub-alt p-2 text-center text-xs text-sub"
                          }
                          onClick={() => setWorld(w.id)}
                        >
                          <span class="text-2xl">{w.emoji}</span>
                          <span class="font-bold">{w.name}</span>
                          <span>
                            {w.gems.map((g) => GEMS[g].emoji).join(" ")}
                          </span>
                        </button>
                      )}
                    </For>
                  </div>
                </GameSetupSection>
              }
            >
              <GameSetupSection title="📅 Today's dig">
                <div class="grid gap-2 text-sm text-sub">
                  <div>
                    {worldById(daily.world).emoji} {worldById(daily.world).name}{" "}
                    · Medium · race Tappy
                  </div>
                  <Show
                    when={me() !== undefined}
                    fallback={<div>Sign in to see the class board.</div>}
                  >
                    <DailyClassBoard
                      collection="dailyDig"
                      day={day}
                      unit="pts"
                    />
                  </Show>
                </div>
              </GameSetupSection>
            </Show>
            <Show when={me() !== undefined}>
              <GemBook gems={book()} />
            </Show>
            <GameSetupSection title="Words">
              <DifficultySegmented
                options={DIG_DIFFICULTIES}
                lockedReason={lv.speedLock}
                selectedLabel={difficulty().label}
                onSelect={(d) => setDifficulty(() => d)}
              />
            </GameSetupSection>
            <GameSetupMore>
              <GameSetupSection title="Word list">
                <WordListPicker
                  lockedReason={lv.listLock}
                  groups={GROUPS}
                  selectedId={selected().id}
                  onSelect={setSelected}
                />
              </GameSetupSection>
            </GameSetupMore>
          </GamePickLayout>
        </Show>

        <Show when={phase() === "loading"}>
          <div class="py-12 text-center text-sub">Loading…</div>
        </Show>

        <Show when={phase() === "lobby"}>
          <div class="grid gap-3 p-6 pt-12 font-kid">
            <div class="text-center">
              <div class="text-sm font-bold tracking-widest text-sub uppercase">
                Room code - tell your friends!
              </div>
              <div class="text-5xl font-bold tracking-[0.25em] text-main">
                {roomCode()}
              </div>
              <div class="mt-2 text-sm text-sub">
                {room()?.wordListLabel} ·{" "}
                {digDifficultyFor(room()?.difficultyLabel ?? "").label} words ·{" "}
                {lobbyPlayers().length}/{MAX_DIGGERS} diggers
              </div>
            </div>
            <div class="grid gap-2 sm:grid-cols-2">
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
            </div>
            <Show when={lobbyPlayers().length < 2}>
              <div class="text-center text-sub">
                Waiting for friends to join…
              </div>
            </Show>
            <InviteClassmates
              gameId="gem-dig"
              code={roomCode()}
              show={room()?.hostUid === me()}
            />
            <Show
              when={room()?.hostUid === me()}
              fallback={
                <div class="text-center text-sub">
                  Waiting for the host to start…
                </div>
              }
            >
              <GameSetupPrimaryAction
                text="Start digging"
                disabled={lobbyPlayers().filter((p) => p.online).length < 2}
                onClick={() => {
                  const r = room();
                  if (r !== null) void startDigRoom(r);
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
          <GemDig
            shaft={shaft()}
            me={lanes()[0] as DigLane}
            lanes={lanes()}
            startsInMs={Math.max(0, startedAt() - now())}
            timeLeftMs={Math.max(0, endsAt() - Math.max(now(), startedAt()))}
            hurry={Object.values(finishTimes()).some((f) => f !== undefined)}
            over={phase() === "result"}
            world={playWorld()}
            onDig={dig}
            onPushBack={pushBack}
            onWord={(w, m) => tracker.word(w, m)}
            onMiss={() => tracker.miss()}
            {...(roomCode() === undefined
              ? {}
              : {
                  reactions: DIG_REACTIONS,
                  onReact: (e: string) => {
                    const code = roomCode();
                    if (code !== undefined) {
                      say(`You ${e}`);
                      void sendDigReaction(code, e).catch(() => undefined);
                    }
                  },
                })}
            {...(toast() === undefined ? {} : { toast: toast() })}
          />
          <Show when={result()}>
            {(r) => (
              <GameResultOverlay
                result={r()}
                note={[claimNote(claim()), extraNote()]
                  .filter((n) => n !== undefined)
                  .join(" ")}
                onPlayAgain={
                  mode() === "solo"
                    ? () => void startSolo()
                    : room()?.hostUid === me()
                      ? () => {
                          const rm = room();
                          if (rm !== null) void rematchDigRoom(rm);
                        }
                      : undefined
                }
                playAgainLabel={mode() === "solo" ? "Dig again" : "Rematch!"}
                onExit={() => props.onClose()}
                extra={
                  <div class="grid gap-2">
                    <PracticeWords words={practice()} />
                    <GemBook gems={book()} />
                  </div>
                }
              />
            )}
          </Show>
        </Show>
      </GameModalFrame>
    </Show>
  );
}
