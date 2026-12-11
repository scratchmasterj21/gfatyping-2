import {
  createEffect,
  createMemo,
  createSignal,
  For,
  JSXElement,
  on,
  onCleanup,
  Show,
  untrack,
} from "solid-js";

import { isCurrentUserStaff } from "../../auth";
import { Fa } from "../../components/common/Fa";
import { UserAvatar } from "../../components/common/UserAvatar";
import { getAuthenticatedUser } from "../../firebase";
import { queryClient } from "../../queries";
import { showErrorNotification } from "../../states/notifications";
import { getSnapshot } from "../../states/snapshot";
import { DifficultySegmented } from "../components/DifficultySegmented";
import { GameModalFrame } from "../components/GameModalFrame";
import { GameModalHeader } from "../components/GameModalHeader";
import { GameMultiplayerRoomFooter } from "../components/GameMultiplayerRoomFooter";
import { GamePickLayout } from "../components/GamePickLayout";
import {
  GameResultOverlay,
  GameResultView,
} from "../components/GameResultOverlay";
import { GameSetupPrimaryAction } from "../components/GameSetupPrimaryAction";
import { GameSetupSection } from "../components/GameSetupSection";
import { InviteClassmates } from "../components/InviteClassmates";
import { MULTIPLAYER_UNLOCK_HINT_GENERIC } from "../components/multiplayer-unlock-hints";
import { SoloTogetherToggle } from "../components/SoloTogetherToggle";
import {
  claimMiniGameReward,
  MiniGameClaim,
  MONSTER_QUEST_PAID_RUNS_PER_DAY,
} from "../mini/mini-game-reward";
import { sfx } from "../mini/mini-sounds";
import { AdventureMap, nextMapStage } from "./AdventureMap";
import { HERO_ART } from "./hero-art";
import { HeroPicker, useQuestHeroes } from "./HeroPicker";
import {
  claimBossRush,
  claimHeroTrial,
  claimQuestMapStage,
  QUEST_LEVEL_STEPS,
} from "./quest-heroes";
import { stageById, stageOpen, stageSetup, stageStars } from "./quest-map";
import {
  closeTimedOut,
  createQuestRoom,
  finishQuestRoom,
  joinQuestRoom,
  leaveQuestRoom,
  openVotes,
  QuestRoom,
  questNow,
  roomInputs,
  roomParty,
  setMyClass,
  startQuestRoom,
  subscribeQuestRoom,
  syncQuestClock,
  writeGuard,
  writeHeroInput,
  writeRally,
  writeVote,
} from "./quest-multiplayer";
import {
  buildParty,
  CLASS_INFO,
  HeroClass,
  HeroInput,
  PARTY_SIZE,
  pendingDeadline,
  QUEST_DIFFICULTIES,
  questAwards,
  questDifficultyFor,
  QuestDifficulty,
  QuestInput,
  questScore,
  QuestSetup,
  QuestState,
  questStars,
  runQuest,
  START_PAUSE_MS,
  TIMEOUT_POWER,
  RUSH_DIFFICULTY,
  rushPlan,
  WEEKLY_DIFFICULTY,
  weeklyPlan,
} from "./quest-rules";
import { trialSetup, trialStars } from "./quest-trials";
import { QuestBattle } from "./QuestBattle";
import {
  formatQuestTime,
  questWeek,
  submitWeeklyTime,
} from "./weekly-quest-db";
import { QuestKind, WeeklyQuestCard } from "./WeeklyQuestCard";

/** Kept as the old Monster Raid id so teacher game settings and coins carry over. */
const GAME_ID = "monster-raid";
const ME = "me";
/** extra wait before anyone closes a timed-out turn, so the player's own answer wins */
const CLOSE_GRACE_MS = 700;

const claimNote = (c: MiniGameClaim | "pending"): string | undefined => {
  if (c === "pending") return "Adding coins…";
  if (c.kind === "coins") return `🪙 +${c.coins} coins!`;
  if (c.kind === "capped") {
    return `You've earned coins ${MONSTER_QUEST_PAID_RUNS_PER_DAY} times today - come back tomorrow for more!`;
  }
  if (c.kind === "signedOut") return "Sign in to earn coins.";
  if (c.kind === "error") return "Couldn't add coins - check your connection.";
  return undefined;
};

type Phase = "pick" | "lobby" | "playing" | "result";

export function MonsterQuestModal(props: {
  open: boolean;
  initialMode?: "solo" | "together";
  multiplayerUnlocked?: boolean;
  onClose: () => void;
}): JSXElement {
  const [phase, setPhase] = createSignal<Phase>("pick");
  const [mode, setMode] = createSignal<"solo" | "together">("solo");
  const [cls, setCls] = createSignal<HeroClass>("knight");
  /** staff pick freely; students get the level their lessons (or teacher) set */
  const [picked, setPicked] = createSignal<QuestDifficulty>(
    QUEST_DIFFICULTIES[0] as QuestDifficulty,
  );
  const [now, setNow] = createSignal(Date.now());
  const [result, setResult] = createSignal<GameResultView | null>(null);
  const [claim, setClaim] = createSignal<MiniGameClaim | "pending">("pending");
  const [kind, setKind] = createSignal<QuestKind>("free");
  const weekly = (): boolean => kind() === "weekly";
  /** Adventure Map stage (solo only) */
  const map = (): boolean => kind() === "map" && mode() === "solo";
  /** Boss Rush (solo only, opens after All Keys) */
  const rush = (): boolean => kind() === "rush" && mode() === "solo";
  const [chestNote, setChestNote] = createSignal<string>();
  const [stageId, setStageId] = createSignal<string>();
  /** my typing this quest, for the results */
  let typing = { chars: 0, ms: 0, errors: 0 };
  const onTyped = (t: { chars: number; ms: number; errors: number }): void => {
    typing = {
      chars: typing.chars + t.chars,
      ms: typing.ms + Math.min(t.ms, 60_000),
      errors: typing.errors + t.errors,
    };
  };
  const [weeklyNote, setWeeklyNote] = createSignal<string>();
  const heroes = useQuestHeroes(() => props.open);
  const staff = (): boolean => isCurrentUserStaff();
  const difficulty = (): QuestDifficulty =>
    staff() ? picked() : questDifficultyFor(heroes.level());
  const [help, setHelp] = createSignal(false);
  /** "📚 Easy words · Medium after Top Row" */
  const wordsNote = (): string => {
    if (weekly()) return `🗓️ Weekly quest · ${WEEKLY_DIFFICULTY} words`;
    if (map()) return "🗺️ Words from the stage's lesson";
    if (rush()) return `👑 Boss Rush · ${RUSH_DIFFICULTY} words`;
    const level = difficulty().label;
    if (staff()) return `📚 ${level} words`;
    if (heroes.levelByTeacher()) {
      return `📚 ${level} words · set by your teacher`;
    }
    const order = QUEST_DIFFICULTIES.map((d) => d.label);
    const next = QUEST_LEVEL_STEPS.find(
      (st) => order.indexOf(st.level) > order.indexOf(level),
    );
    return next === undefined
      ? `📚 ${level} words`
      : `📚 ${level} words · ${next.level} after ${next.requiresName}`;
  };
  // a bought hero switched off (or not owned on this account): back to knight
  createEffect(() => {
    if (!heroes.canPlay(cls())) setCls("knight");
  });
  // the map is solo only
  createEffect(() => {
    if (mode() === "together" && (kind() === "map" || kind() === "rush")) {
      setKind("free");
    }
  });
  // on the map, start on the next stage to play
  createEffect(() => {
    if (kind() !== "map") return;
    const cur = stageId();
    const stage = cur === undefined ? undefined : stageById(cur);
    if (stage === undefined || !stageOpen(stage, heroes.lessonDone)) {
      setStageId(nextMapStage(heroes.lessonDone, heroes.mapStars())?.id);
    }
  });
  const mapStage = (): ReturnType<typeof stageById> => {
    const id = stageId();
    const stage = id === undefined ? undefined : stageById(id);
    return stage !== undefined && stageOpen(stage, heroes.lessonDone)
      ? stage
      : undefined;
  };

  // solo
  const [solo, setSolo] = createSignal<{
    setup: QuestSetup;
    startAt: number;
    inputs: QuestInput[];
    times: number[];
  } | null>(null);

  // together
  const [roomBusy, setRoomBusy] = createSignal(false);
  const [joinCode, setJoinCode] = createSignal("");
  const [roomCode, setRoomCode] = createSignal<string>();
  const [room, setRoom] = createSignal<QuestRoom | null>(null);
  let unsubscribeRoom: (() => void) | undefined;
  let closeTried = -1;

  const uid = (): string | undefined => getAuthenticatedUser()?.uid;
  const myId = (): string => (mode() === "solo" ? ME : (uid() ?? ME));
  const clock = (): number => (mode() === "together" ? questNow() : Date.now());

  createEffect(
    on(phase, (p, prev) => {
      if (p === "playing" && prev !== "playing") {
        typing = { chars: 0, ms: 0, errors: 0 };
      }
    }),
  );
  createEffect(() => {
    if (phase() !== "playing" && phase() !== "result") return;
    const t = setInterval(() => setNow(clock()), 100);
    onCleanup(() => clearInterval(t));
  });

  // ---------------------------------------------------------- the quest
  // same quest = same object (each room update used to build a new one)
  const setup = createMemo(
    (): QuestSetup | null => {
      if (mode() === "solo") return solo()?.setup ?? null;
      const r = room();
      if (r === null || r.party === undefined) return null;
      if (r.weekly !== undefined) {
        const plan = weeklyPlan(r.weekly);
        return {
          seed: plan.seed,
          difficulty: questDifficultyFor(WEEKLY_DIFFICULTY),
          party: roomParty(r),
          weekly: plan,
        };
      }
      return {
        seed: r.seed,
        difficulty: questDifficultyFor(r.difficultyLabel),
        party: roomParty(r),
      };
    },
    null,
    {
      equals: (a, b) =>
        a === b ||
        (a !== null &&
          b !== null &&
          a.seed === b.seed &&
          a.difficulty.label === b.difficulty.label &&
          a.party.map((h) => `${h.slot}:${h.uid}:${h.cls}`).join() ===
            b.party.map((h) => `${h.slot}:${h.uid}:${h.cls}`).join()),
    },
  );
  const startAt = (): number =>
    mode() === "solo" ? (solo()?.startAt ?? 0) : (room()?.startAt ?? 0);
  const log = createMemo((): { inputs: QuestInput[]; times: number[] } => {
    if (mode() === "solo") {
      const s = solo();
      return { inputs: s?.inputs ?? [], times: s?.times ?? [] };
    }
    const r = room();
    return r === null ? { inputs: [], times: [] } : roomInputs(r);
  });
  const state = createMemo(() => {
    const s = setup();
    return s === null ? null : runQuest(s, log().inputs);
  });
  const deadline = createMemo(() => {
    const st = state();
    return st === null ? null : pendingDeadline(st, startAt(), log().times);
  });

  const pushSolo = (input: QuestInput): void => {
    setSolo((s) =>
      s === null
        ? s
        : {
            ...s,
            inputs: [...s.inputs, input],
            times: [...s.times, Date.now()],
          },
    );
  };

  const onHero = (input: HeroInput): void => {
    const p = state()?.pending;
    if (p?.kind !== "hero") return;
    if (mode() === "solo") {
      pushSolo(input);
      return;
    }
    const code = roomCode();
    if (code !== undefined) {
      void writeHeroInput(code, p.n, input).catch(() => undefined);
    }
  };

  /** online: rally words typed during a friend's turn */
  const onRally = (n: number, count: number): void => {
    const code = roomCode();
    if (code === undefined) return;
    void writeRally(code, n, count).catch(() => undefined);
  };

  const onGuard = (): void => {
    const p = state()?.pending;
    if (p?.kind !== "guard" && p?.kind !== "challenge") return;
    if (mode() === "solo") {
      pushSolo({ kind: "guard", guards: { [ME]: true } });
      return;
    }
    const code = roomCode();
    if (code !== undefined) {
      void writeGuard(code, p.n, Object.keys(p.words)).catch(() => undefined);
    }
  };

  const onVote = (choice: string): void => {
    const p = state()?.pending;
    if (p?.kind !== "vote" && p?.kind !== "pick") return;
    if (mode() === "solo") {
      pushSolo({ kind: "vote", votes: { [ME]: choice } });
      return;
    }
    const code = roomCode();
    if (code !== undefined) {
      void writeVote(code, p.n, choice, p.voters).catch(() => undefined);
    }
  };
  const liveVotes = (): Record<string, string> | undefined => {
    const r = room();
    const p = state()?.pending;
    return r === null || (p?.kind !== "vote" && p?.kind !== "pick")
      ? undefined
      : openVotes(r, p.n);
  };

  /** a player who left (closed the tab, lost wifi) */
  const isOffline = (u: string): boolean =>
    room()?.players[u]?.online === false;
  /**
   * Online: nobody left to wait for, so close the turn now instead of
   * running the clock - everyone still here has voted / guarded, or the
   * player whose move it is has left. (Choice screens used to sit for the
   * full timer waiting on a student who'd gone, which felt like a loop.)
   */
  const nothingToWaitFor = (p: NonNullable<QuestState["pending"]>): boolean => {
    const r = room();
    if (r === null) return false;
    if (p.kind === "hero") return isOffline(p.uid);
    if (p.kind === "vote" || p.kind === "pick") {
      const votes = openVotes(r, p.n) ?? {};
      const here = p.voters.filter((u) => !isOffline(u));
      return here.every((u) => votes[u] !== undefined);
    }
    const raw = (r.inputs ?? {}) as Record<
      string,
      { kind?: string; guards?: Record<string, boolean>; closed?: boolean }
    >;
    const entry = raw[String(p.n)];
    const guards = entry?.kind === "guard" ? (entry.guards ?? {}) : {};
    const here = Object.keys(p.words).filter((u) => !isOffline(u));
    return here.every((u) => guards[u] === true);
  };

  // turn timer ran out: answer for the slow player
  createEffect(() => {
    const st = state();
    const d = deadline();
    if (st === null || d === null || st.pending === null || st.over) return;
    const p = st.pending;
    const early = mode() === "together" && nothingToWaitFor(p);
    if (now() < d && !early) return;
    if (mode() === "solo") {
      untrack(() =>
        pushSolo(
          p.kind === "hero"
            ? {
                kind: "hero",
                action: "attack",
                power: TIMEOUT_POWER,
                timeout: true,
              }
            : p.kind === "vote" || p.kind === "pick"
              ? { kind: "vote", votes: {} }
              : { kind: "guard", guards: {} },
        ),
      );
      return;
    }
    // online: anyone may close it, a moment late so the player's answer wins
    if ((!early && now() < d + CLOSE_GRACE_MS) || closeTried === p.n) return;
    closeTried = p.n;
    const code = roomCode();
    if (code !== undefined) {
      const closeAs =
        p.kind === "pick" ? "vote" : p.kind === "challenge" ? "guard" : p.kind;
      void closeTimedOut(code, p.n, closeAs).catch(() => {
        closeTried = -1;
      });
    }
  });

  const finish = (): void => {
    const st = untrack(state);
    if (st === null || phase() === "result") return;
    const me = st.heroes.find((h) => h.uid === myId());
    const myStats = me === undefined ? undefined : st.stats[me.slot];
    const best = Math.max(
      0,
      ...st.heroes
        .filter((h) => h.uid !== null)
        .map((h) => st.stats[h.slot]?.damage ?? 0),
    );
    const stats = myStats ?? { damage: 0, healed: 0, guards: 0, crits: 0 };
    const mvp =
      mode() === "together" && stats.damage > 0 && stats.damage === best;
    const words = Math.round(typing.chars / 5);
    const wpm = typing.ms > 0 ? Math.round(words / (typing.ms / 60_000)) : 0;
    const accuracy =
      typing.chars > 0
        ? Math.round((typing.chars / (typing.chars + typing.errors)) * 100)
        : 100;
    const score = questScore({
      won: st.won,
      stats,
      battlesWon: st.won ? st.battles : st.battle,
      mvp,
      words,
    });
    if (st.won) sfx.finish();
    const r = untrack(room);
    if (r !== null && r.hostUid === uid() && r.status === "playing") {
      void finishQuestRoom(r.code).catch(() => undefined);
    }
    const awards =
      mode() === "together" ? questAwards(st.heroes, st.stats) : [];
    const plan = untrack(setup)?.weekly;
    const stage = untrack(setup)?.stage;
    const trial = untrack(setup)?.trial;
    const stars =
      trial !== undefined
        ? trialStars(st, me?.slot ?? 0)
        : stage === undefined
          ? questStars(st.won, st.heroes)
          : stageStars(st.won, st.heroes);
    const clearMs = clock() - startAt();
    setWeeklyNote(undefined);
    setChestNote(undefined);
    if (trial !== undefined && stars > 0 && getAuthenticatedUser() !== null) {
      const before = untrack(heroes.trialStars)[trial.hero] ?? 0;
      if (stars > before) {
        setChestNote("Saving your stars…");
        void claimHeroTrial(trial.hero, stars).then((r) => {
          if (r === null) {
            setChestNote("Couldn't save your stars - check your connection.");
            return;
          }
          heroes.setTrialStars(r.stars);
          setChestNote(
            r.coins > 0
              ? `🎁 Trial stars: +${r.coins} coins!`
              : `⭐ New best: ${stars} stars!`,
          );
        });
      }
    }
    const rushRun = untrack(setup)?.rush;
    if (rushRun !== undefined && st.won && getAuthenticatedUser() !== null) {
      setWeeklyNote("Sending your class time…");
      void submitWeeklyTime(rushRun.week, clearMs, "bossRush")
        .then((best) => {
          setWeeklyNote(
            best
              ? "🏆 New Boss Rush record for your class!"
              : "⏱️ Time saved - your class already has a faster one.",
          );
          void queryClient.invalidateQueries({
            queryKey: ["bossRush", rushRun.week],
          });
        })
        .catch(() => setWeeklyNote("Couldn't send your time."));
      if (!untrack(heroes.rushCleared)) {
        void claimBossRush().then((r) => {
          if (r === null) return;
          heroes.setRushCleared();
          if (r.coins > 0) {
            setChestNote(`🎁 Boss Slayer chest: +${r.coins} coins!`);
          }
        });
      }
    }
    if (stage !== undefined && stars > 0 && getAuthenticatedUser() !== null) {
      const before = untrack(heroes.mapStars)[stage.id] ?? 0;
      if (stars > before) {
        setWeeklyNote("Opening your chest…");
        void claimQuestMapStage(stage.id, stars).then((r) => {
          if (r === null) {
            setWeeklyNote("Couldn't save your stars - check your connection.");
            return;
          }
          heroes.setMapStars(r.stars);
          setWeeklyNote(
            r.coins > 0
              ? `🎁 Stage chest: +${r.coins} coins!`
              : `⭐ New best: ${stars} stars!`,
          );
        });
      }
    }
    if (plan !== undefined && st.won && getAuthenticatedUser() !== null) {
      setWeeklyNote("Sending your class time…");
      void submitWeeklyTime(plan.week, clearMs)
        .then((best) => {
          setWeeklyNote(
            best
              ? "🏆 New best time for your class this week!"
              : "⏱️ Time saved - your class already has a faster one.",
          );
          void queryClient.invalidateQueries({
            queryKey: ["weeklyQuest", plan.week],
          });
        })
        .catch(() => setWeeklyNote("Couldn't send your time."));
    }
    setResult({
      headline: st.won
        ? trial !== undefined
          ? `Trial cleared! ${"⭐".repeat(stars)}`
          : rushRun !== undefined
            ? "Boss Rush cleared! 👑 You're a Boss Slayer!"
            : stage !== undefined
              ? "Stage cleared! 🎉"
              : "Quest complete! 🎉"
        : trial !== undefined
          ? "Not this time - try the trial again!"
          : rushRun !== undefined
            ? `You beat ${st.battle} of ${st.battles} bosses!`
            : st.battle === st.battles - 1 && st.battles > 1
              ? "So close! The boss won this time."
              : "The monsters won this time!",
      score,
      stars,
      stats: [
        { label: "⌨️ words typed", value: String(words) },
        { label: "typing speed", value: `${wpm} WPM` },
        { label: "accuracy", value: `${accuracy}%` },
        { label: "your damage", value: String(stats.damage) },
        { label: "healing", value: String(stats.healed) },
        { label: "guards", value: `🛡️ ${stats.guards}` },
        { label: "critical hits", value: `⭐ ${stats.crits}` },
        ...((plan !== undefined || rushRun !== undefined) && st.won
          ? [
              {
                label: plan !== undefined ? "🗓️ weekly time" : "👑 rush time",
                value: formatQuestTime(clearMs),
              },
            ]
          : []),
        ...awards.map((a) => ({
          label: `${a.icon} ${a.title}`,
          value: `${a.names.join(" & ")} (${a.value})`,
        })),
      ],
    });
    setPhase("result");
    setClaim("pending");
    void claimMiniGameReward(GAME_ID, score).then(setClaim);
  };

  // ---------------------------------------------------------- solo
  /** a hero's trial (solo, words at your level) */
  const startTrial = (hero: HeroClass): void => {
    setResult(null);
    setCls(hero);
    setSolo({
      setup: trialSetup(
        { uid: ME, name: getSnapshot()?.name ?? "You", cls: hero },
        difficulty(),
        Math.floor(Math.random() * 2 ** 31),
      ),
      startAt: Date.now() + START_PAUSE_MS,
      inputs: [],
      times: [],
    });
    setNow(Date.now());
    setPhase("playing");
  };
  const startSolo = (): void => {
    setResult(null);
    const player = { uid: ME, name: getSnapshot()?.name ?? "You", cls: cls() };
    const stage = map() ? mapStage() : undefined;
    if (stage !== undefined) {
      void stageSetup(stage, player, Math.floor(Math.random() * 2 ** 31)).then(
        (stageQuest) => {
          setSolo({
            setup: stageQuest,
            startAt: Date.now() + START_PAUSE_MS,
            inputs: [],
            times: [],
          });
          setNow(Date.now());
          setPhase("playing");
        },
      );
      return;
    }
    const party = buildParty([player]);
    if (rush()) {
      const r = rushPlan(questWeek());
      setSolo({
        setup: {
          seed: r.seed,
          difficulty: questDifficultyFor(RUSH_DIFFICULTY),
          party,
          rush: r,
        },
        startAt: Date.now() + START_PAUSE_MS,
        inputs: [],
        times: [],
      });
      setNow(Date.now());
      setPhase("playing");
      return;
    }
    const plan = weekly() ? weeklyPlan(questWeek()) : undefined;
    setSolo({
      setup:
        plan === undefined
          ? {
              seed: Math.floor(Math.random() * 2 ** 31),
              difficulty: difficulty(),
              party,
            }
          : {
              seed: plan.seed,
              difficulty: questDifficultyFor(WEEKLY_DIFFICULTY),
              party,
              weekly: plan,
            },
      startAt: Date.now() + START_PAUSE_MS,
      inputs: [],
      times: [],
    });
    setNow(Date.now());
    setPhase("playing");
  };

  // ---------------------------------------------------------- together
  const watchRoom = (code: string): void => {
    unsubscribeRoom?.();
    closeTried = -1;
    setRoomCode(code);
    setPhase("lobby");
    void syncQuestClock();
    unsubscribeRoom = subscribeQuestRoom(code, (next) =>
      untrack(() => onRoom(next)),
    );
  };

  const onRoom = (next: QuestRoom | null): void => {
    if (next === null) {
      setRoom(null);
      setRoomCode(undefined);
      if (phase() !== "result") {
        setPhase("pick");
        showErrorNotification("The Monster Quest room was closed");
      }
      return;
    }
    setRoom(next);
    if (next.status === "playing" && phase() === "lobby") {
      if (!roomParty(next).some((h) => h.uid === uid())) {
        showErrorNotification("That quest started without you");
        void leaveRoom();
        setPhase("pick");
        return;
      }
      setNow(questNow());
      setPhase("playing");
    }
  };

  const createRoom = async (): Promise<void> => {
    if (props.multiplayerUnlocked !== true) {
      showErrorNotification(MULTIPLAYER_UNLOCK_HINT_GENERIC);
      return;
    }
    setRoomBusy(true);
    try {
      watchRoom(
        await createQuestRoom({
          difficultyLabel: weekly() ? WEEKLY_DIFFICULTY : difficulty().label,
          cls: cls(),
          ...(weekly() ? { weekly: questWeek() } : {}),
        }),
      );
    } catch (e) {
      showErrorNotification("Could not create a room", { error: e });
    } finally {
      setRoomBusy(false);
    }
  };

  const joinRoom = async (): Promise<void> => {
    setRoomBusy(true);
    try {
      watchRoom(
        await joinQuestRoom(joinCode(), cls(), (r) =>
          r.weekly !== undefined ? undefined : heroes.roomLock(r),
        ),
      );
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
    if (code !== undefined) await leaveQuestRoom(code).catch(() => undefined);
  };

  const reset = (): void => {
    setSolo(null);
    setResult(null);
    setPhase("pick");
    void leaveRoom();
  };
  createEffect(() => {
    if (!props.open) {
      untrack(reset);
    } else {
      setMode(
        props.initialMode === "together" && props.multiplayerUnlocked === true
          ? "together"
          : "solo",
      );
    }
  });
  onCleanup(() => {
    void leaveRoom();
  });

  const lobbyPlayers = (): QuestRoom["players"][string][] =>
    Object.values(room()?.players ?? {}).sort(
      (a, b) => a.joinedAt - b.joinedAt,
    );
  const onlineCount = (): number =>
    lobbyPlayers().filter((p) => p.online).length;
  const takenByOthers = (): Set<HeroClass | undefined> =>
    new Set(
      lobbyPlayers()
        .filter((p) => p.uid !== uid() && p.online)
        .map((p) => p.cls),
    );
  const myLobbyClass = (): HeroClass | undefined =>
    room()?.players[uid() ?? ""]?.cls;

  return (
    <Show when={props.open}>
      <GameModalFrame
        layout={
          phase() === "playing" || phase() === "result" ? "playing" : "pick"
        }
        needsKeyboard={false}
        wide
        onClose={() => props.onClose()}
      >
        <Show when={phase() === "pick"}>
          <GamePickLayout
            header={
              <GameModalHeader
                title="Monster Quest"
                onClose={() => props.onClose()}
              />
            }
            footer={
              <div class="grid gap-2">
                <div class="text-center font-kid text-sm text-sub">
                  {wordsNote()}
                </div>
                <Show
                  when={mode() === "together"}
                  fallback={
                    <GameSetupPrimaryAction
                      text={
                        rush()
                          ? heroes.rushOpen()
                            ? "Start the Boss Rush!"
                            : "Finish All Keys to unlock"
                          : !map()
                            ? "Start the quest!"
                            : mapStage() === undefined
                              ? "Finish a lesson to open the map"
                              : `Play: ${mapStage()?.name ?? ""}`
                      }
                      disabled={
                        (!weekly() && !heroes.levelReady()) ||
                        (map() && mapStage() === undefined) ||
                        (rush() && !heroes.rushOpen())
                      }
                      onClick={startSolo}
                    />
                  }
                >
                  <GameMultiplayerRoomFooter
                    gameId={GAME_ID}
                    roomBusy={roomBusy() || (!weekly() && !heroes.levelReady())}
                    joinCode={joinCode()}
                    onJoinCodeChange={setJoinCode}
                    onCreateRoom={() => void createRoom()}
                    onJoinRoom={() => void joinRoom()}
                    createLabel="Host a quest for friends"
                  />
                </Show>
              </div>
            }
          >
            <Show
              when={!help()}
              fallback={
                <GameSetupSection title="How to play" accent>
                  <ul class="grid gap-2 font-kid text-base text-text">
                    <li>🔁 Heroes and monsters take turns.</li>
                    <li>
                      ⌨️ On your turn, type a move&apos;s name (like
                      &ldquo;attack&rdquo;), then type its words - fast and no
                      mistakes = ⭐ critical hit! Clean turns in a row = 🔥
                      streak.
                    </li>
                    <li>
                      🛡️ When a monster attacks you, type the guard word quickly
                      to take less damage.
                    </li>
                    <li>🗺️ Vote for a land, then pick which boss to face.</li>
                    <li>
                      🧰 Between fights: treasure, traps, fairies and a shop -
                      and a ⭐ level up after the first fight with a super move
                      that recharges!
                    </li>
                    <li>
                      💡 Every monster has a trick - read the tip when it
                      appears!
                    </li>
                    <li>
                      💥 Use special moves one after another for a COMBO. Good
                      typing fills 🌟 Team Spirit - then everyone types together
                      for a TEAM ATTACK!
                    </li>
                    <li>
                      🏷️ Little badges show what&apos;s going on: 🛡️ shields, 🎯
                      marked monsters, 💤 sleeping monsters, 🌟 spirit friends
                      and more.
                    </li>
                    <li>
                      🦸 Finish lesson groups to unlock new hero sets (and new
                      lands!) - tap a hero tab to see them and buy them with
                      coins, if your teacher has them on.
                    </li>
                    <li>
                      📚 Your words get harder as you finish lessons: Medium
                      after Top Row, Hard after All Keys.
                    </li>
                    <li>👑 Win 2 battles, then beat the boss!</li>
                    <li>
                      🗺️ Adventure Map: every lesson you finish opens a stage
                      with that lesson&apos;s words. Clear it for a 🎁 coin
                      chest, get ★★★ for a bonus, and beat each world&apos;s 👑
                      boss!
                    </li>
                    <li>
                      👑 Boss Rush (after All Keys): this week&apos;s bosses
                      back to back - your health carries over. First clear = 🏆
                      Boss Slayer, then race your class for the fastest time!
                    </li>
                    <li>
                      🎯 Hero Trials: every hero you can play has a short
                      challenge that shows off their skill - tap a hero, then
                      &ldquo;Try the trial&rdquo; for up to ★★★ and coins.
                    </li>
                    <li>
                      🪙 Earn coins for up to {MONSTER_QUEST_PAID_RUNS_PER_DAY}{" "}
                      quests a day - more typing means more coins.
                    </li>
                  </ul>
                  <button
                    type="button"
                    class="press-3d min-h-11 cursor-pointer rounded-xl bg-main font-kid font-bold text-bg"
                    onClick={() => setHelp(false)}
                  >
                    ← Back to the quest
                  </button>
                </GameSetupSection>
              }
            >
              <div class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-sub-alt/60 px-3 py-2 font-kid text-sm text-text">
                <span>⌨️ Type the move</span>
                <span>🛡️ Guard when hit</span>
                <span>👑 Beat the boss</span>
                <button
                  type="button"
                  class="ml-auto flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-main px-3 font-bold text-bg"
                  onClick={() => setHelp(true)}
                >
                  <Fa icon="fa-question-circle" />
                  How to play
                </button>
              </div>
              <div class="grid gap-x-4 md:grid-cols-2">
                <GameSetupSection title="Play with">
                  <SoloTogetherToggle
                    mode={mode()}
                    multiplayerUnlocked={props.multiplayerUnlocked === true}
                    unlockHint={MULTIPLAYER_UNLOCK_HINT_GENERIC}
                    onModeChange={setMode}
                    soloLabel="me + helpers"
                    togetherLabel={`friends (up to ${PARTY_SIZE})`}
                  />
                </GameSetupSection>
                <GameSetupSection title="Quest">
                  <WeeklyQuestCard
                    week={questWeek()}
                    kind={kind()}
                    onSelect={setKind}
                    soloOnlyOff={mode() === "together"}
                    rushOpen={heroes.rushOpen()}
                    rushCleared={heroes.rushCleared()}
                  />
                </GameSetupSection>
              </div>
              <Show when={map()}>
                <GameSetupSection title="Adventure Map">
                  <AdventureMap
                    lessonDone={heroes.lessonDone}
                    stars={heroes.mapStars()}
                    selected={stageId()}
                    onSelect={setStageId}
                  />
                </GameSetupSection>
              </Show>
              <GameSetupSection title="Pick your hero">
                <HeroPicker
                  heroes={heroes}
                  selected={cls()}
                  onSelect={setCls}
                  onTrial={
                    mode() === "solo" && heroes.levelReady()
                      ? startTrial
                      : undefined
                  }
                />
              </GameSetupSection>
              <Show when={staff() && kind() === "free"}>
                <GameSetupSection title="Words (staff)">
                  <DifficultySegmented
                    compact
                    options={QUEST_DIFFICULTIES}
                    selectedLabel={difficulty().label}
                    onSelect={(d) => setPicked(() => d)}
                  />
                </GameSetupSection>
              </Show>
            </Show>
          </GamePickLayout>
        </Show>

        <Show when={phase() === "lobby"}>
          <GamePickLayout
            header={
              <GameModalHeader
                title="Monster Quest"
                onClose={() => props.onClose()}
              />
            }
            footer={
              <div class="grid gap-2 font-kid">
                <Show
                  when={room()?.hostUid === uid()}
                  fallback={
                    <div class="text-center text-sub">
                      Waiting for the host to start…
                    </div>
                  }
                >
                  <GameSetupPrimaryAction
                    text="Start the quest!"
                    disabled={onlineCount() < 2}
                    onClick={() => {
                      const r = room();
                      if (r !== null) void startQuestRoom(r);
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
            }
          >
            <div class="grid gap-3 font-kid">
              <div class="text-center">
                <div class="text-sm font-bold tracking-widest text-sub uppercase">
                  Room code - tell your friends!
                </div>
                <div class="text-4xl font-bold tracking-[0.25em] text-main">
                  {roomCode()}
                </div>
                <div class="mt-2 text-sm text-sub">
                  {room()?.weekly !== undefined ? "🗓️ Weekly quest · " : ""}
                  {questDifficultyFor(room()?.difficultyLabel ?? "").label}{" "}
                  words (the host&apos;s level) · {lobbyPlayers().length}/
                  {PARTY_SIZE} heroes · helpers fill empty spots
                </div>
              </div>
              <For each={lobbyPlayers()}>
                {(player) => (
                  <div class="flex items-center gap-3 rounded-xl bg-sub-alt px-3 py-1.5">
                    <UserAvatar uid={player.uid} class="h-8 w-8" />
                    <span class="flex-1 truncate text-lg font-bold text-text">
                      {player.name}
                      {player.uid === room()?.hostUid ? " · host" : ""}
                    </span>
                    <Show when={player.cls}>
                      {(c) => (
                        <span class="flex items-center gap-1 text-text">
                          <img
                            src={HERO_ART[c()]}
                            alt=""
                            class="h-8 w-8 [image-rendering:pixelated]"
                          />
                          {CLASS_INFO[c()].name}
                        </span>
                      )}
                    </Show>
                    <span class={player.online ? "text-main" : "text-sub"}>
                      {player.online ? "ready" : "offline"}
                    </span>
                  </div>
                )}
              </For>
              <div>
                <div class="mb-2 text-sm font-bold text-sub">Your hero</div>
                <HeroPicker
                  heroes={heroes}
                  selected={myLobbyClass() ?? cls()}
                  taken={takenByOthers()}
                  onSelect={(c) => {
                    setCls(c);
                    const code = roomCode();
                    if (code !== undefined) {
                      void setMyClass(code, c).catch(() => undefined);
                    }
                  }}
                />
              </div>
              <Show when={onlineCount() < 2}>
                <div class="text-center text-sub">
                  Waiting for friends to join… (need 2)
                </div>
              </Show>
              <InviteClassmates
                gameId={GAME_ID}
                code={roomCode()}
                show={room()?.hostUid === uid()}
              />
            </div>
          </GamePickLayout>
        </Show>

        <Show when={phase() === "playing" || phase() === "result"}>
          <Show when={setup()}>
            {(s) => (
              <Show when={state()}>
                {(st) => (
                  <QuestBattle
                    setup={s()}
                    state={st()}
                    myUid={myId()}
                    now={now()}
                    startAt={startAt()}
                    deadline={deadline()}
                    onHero={onHero}
                    onGuard={onGuard}
                    onVote={onVote}
                    onTyped={onTyped}
                    openVotes={liveVotes()}
                    {...(mode() === "solo" ? {} : { onRally })}
                    onFinished={finish}
                  />
                )}
              </Show>
            )}
          </Show>
          <Show when={result()}>
            {(r) => (
              <GameResultOverlay
                result={r()}
                note={[weeklyNote(), chestNote(), claimNote(claim())]
                  .filter((n) => n !== undefined)
                  .join(" ")}
                onPlayAgain={
                  mode() !== "solo"
                    ? undefined
                    : () => {
                        const t = untrack(setup)?.trial;
                        if (t === undefined) startSolo();
                        else startTrial(t.hero);
                      }
                }
                onExit={() => {
                  // map stages go back to the map
                  const run = untrack(setup);
                  if (run?.stage !== undefined || run?.trial !== undefined) {
                    setResult(null);
                    setPhase("pick");
                  } else {
                    props.onClose();
                  }
                }}
              />
            )}
          </Show>
        </Show>
      </GameModalFrame>
    </Show>
  );
}
