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

import { isCurrentUserStaff } from "../../auth";
import { UserAvatar } from "../../components/common/UserAvatar";
import { getAuthenticatedUser } from "../../firebase";
import { showErrorNotification } from "../../states/notifications";
import { cn } from "../../utils/cn";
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
import { GameSetupPrimaryAction } from "../components/GameSetupPrimaryAction";
import { GameSetupSection } from "../components/GameSetupSection";
import { InviteClassmates } from "../components/InviteClassmates";
import { MULTIPLAYER_UNLOCK_HINT_GENERIC } from "../components/multiplayer-unlock-hints";
import { PracticeWords } from "../components/PracticeWords";
import { SoloTogetherToggle } from "../components/SoloTogetherToggle";
import { dailyDay } from "../ghost-hunter/daily-haunting";
import { claimMiniGameReward, MiniGameClaim } from "../mini/mini-game-reward";
import { sfx } from "../mini/mini-sounds";
import { submitDailyBest } from "../shared/daily-board";
import { TypingReport, TypingTracker } from "../shared/typing-report";
import { createPickGuard, useGameLevel } from "../use-game-level";
import { PET_ART } from "./ship-art";
import {
  claimShipCollection,
  claimShipGalaxy,
  ownedUpgrades,
  useHangar,
} from "./ship-hangar";
import {
  createShipRoom,
  finishShipRoom,
  joinShipRoom,
  leaveShipRoom,
  roomCrew,
  setMyStation,
  ShipRoom,
  shipNow,
  startShipRoom,
  subscribeShipRoom,
  syncShipClock,
  writeDone,
  writeHands,
} from "./ship-multiplayer";
import {
  BOSS_INFO,
  buildCrew,
  CREW_SIZE,
  emptyStats,
  myPetCounts,
  PET_KINDS,
  DAILY_SHIP_LEVEL,
  dailyShipPlan,
  GALAXY,
  GALAXY_CHEST,
  GalaxySector,
  powerId,
  PowerKind,
  RARE_PETS,
  routeOf,
  SHIP_UPGRADES,
  ShipUpgrade,
  bossOf,
  SHIP_DIFFICULTIES,
  shipAwards,
  shipDifficultyFor,
  ShipDifficulty,
  ShipFacts,
  shipScore,
  ShipSetup,
  shipStars,
  shipTasks,
  shipView,
  START_PAUSE_MS,
  STATION_INFO,
  Station,
  STATIONS,
  Task,
} from "./ship-rules";
import { ShipGame } from "./ShipGame";
import { ShipHangar } from "./ShipHangar";

const GAME_ID = "rescue-ship";
const ME = "me";
const RESULT_PAUSE_MS = 1800;

const claimNote = (c: MiniGameClaim | "pending"): string | undefined => {
  if (c === "pending") return "Adding coins…";
  if (c.kind === "coins") return `🪙 +${c.coins} coins!`;
  if (c.kind === "capped") return "You've earned today's coins for this game.";
  if (c.kind === "signedOut") return "Sign in to earn coins.";
  if (c.kind === "error") return "Couldn't add coins - check your connection.";
  return undefined;
};

type Phase = "pick" | "lobby" | "playing" | "result";

export function RescueShipModal(props: {
  open: boolean;
  initialMode?: "solo" | "together";
  multiplayerUnlocked?: boolean;
  onClose: () => void;
}): JSXElement {
  const [phase, setPhase] = createSignal<Phase>("pick");
  const [mode, setMode] = createSignal<"solo" | "together">("solo");
  const [station, setStation] = createSignal<Station>("pilot");
  const [difficulty, setDifficulty] = createSignal<ShipDifficulty>(
    SHIP_DIFFICULTIES[0] as ShipDifficulty,
  );
  const lv = useGameLevel(() => props.open);
  createPickGuard(
    difficulty,
    (d) => setDifficulty(() => d),
    lv.wordsLock,
    () => SHIP_DIFFICULTIES,
  );
  const hangar = useHangar(() => props.open);
  /** solo missions: free flight, today's Daily Rescue, a Galaxy sector */
  const [mission, setMission] = createSignal<"free" | "daily" | "galaxy">(
    "free",
  );
  const [sectorId, setSectorId] = createSignal<string>();
  const sectorOpen = (x: GalaxySector): boolean =>
    isCurrentUserStaff() || lv.groupDone(x.requires);
  const sector = (): GalaxySector | undefined => {
    const x = GALAXY.find((g) => g.id === sectorId());
    return x !== undefined && sectorOpen(x) ? x : undefined;
  };
  const day = dailyDay();
  const [extraNote, setExtraNote] = createSignal<string>();
  /** which mission the current run is (set at launch) */
  let runMission: { kind: "free" | "daily" | "galaxy"; sector?: string } = {
    kind: "free",
  };
  /** my upgrades (staff: all of them) */
  const myUpgrades = (): ShipUpgrade[] =>
    isCurrentUserStaff() ? SHIP_UPGRADES : ownedUpgrades(hangar.state().owned);
  const [now, setNow] = createSignal(Date.now());
  const [result, setResult] = createSignal<GameResultView | null>(null);
  const [claim, setClaim] = createSignal<MiniGameClaim | "pending">("pending");
  const [report, setReport] = createSignal<TypingReport | null>(null);
  let tracker = new TypingTracker();
  let resultTimer: ReturnType<typeof setTimeout> | undefined;
  let finished = false;

  // solo
  const [solo, setSolo] = createSignal<{
    setup: ShipSetup;
    facts: ShipFacts;
  } | null>(null);

  // together
  const [roomBusy, setRoomBusy] = createSignal(false);
  const [joinCode, setJoinCode] = createSignal("");
  const [roomCode, setRoomCode] = createSignal<string>();
  const [room, setRoom] = createSignal<ShipRoom | null>(null);
  let unsubscribeRoom: (() => void) | undefined;

  const uid = (): string | undefined => getAuthenticatedUser()?.uid;
  const myId = (): string => (mode() === "solo" ? ME : (uid() ?? ME));
  const clock = (): number => (mode() === "together" ? shipNow() : Date.now());

  createEffect(() => {
    if (phase() !== "playing" && phase() !== "result") return;
    const t = setInterval(() => setNow(clock()), 100);
    onCleanup(() => clearInterval(t));
  });

  // ---------------------------------------------------------- the run
  const setup = createMemo((): ShipSetup | null => {
    if (mode() === "solo") return solo()?.setup ?? null;
    const r = room();
    if (r === null || r.crew === undefined) return null;
    return {
      seed: r.seed,
      difficulty: shipDifficultyFor(r.difficultyLabel),
      crew: roomCrew(r),
      rotate: true,
      ...(r.upgrades === undefined ? {} : { upgrades: r.upgrades }),
    };
  });
  const facts = createMemo((): ShipFacts | null => {
    if (mode() === "solo") return solo()?.facts ?? null;
    const r = room();
    if (r === null || r.startAt === undefined) return null;
    return { startAt: r.startAt, done: r.done ?? {}, hands: r.hands ?? {} };
  });
  /** the zones picked at the stops (only a new pick rebuilds the tasks) */
  const route = createMemo(
    () => {
      const s = setup();
      const f = facts();
      return s === null || f === null ? undefined : routeOf(s, f);
    },
    undefined,
    { equals: (a, b) => a?.join() === b?.join() },
  );
  const tasks = createMemo(() => {
    const s = setup();
    const r = route();
    return s === null
      ? []
      : shipTasks(s.seed, s.difficulty, {
          captain: s.captain !== undefined,
          ...(r === undefined ? {} : { route: r }),
          ...(s.upgrades === undefined ? {} : { upgrades: s.upgrades }),
        });
  });
  const view = createMemo(() => {
    const s = setup();
    const f = facts();
    return s === null || f === null ? null : shipView(s, tasks(), f, now());
  });
  const myHands = createMemo(
    () =>
      new Set(
        Object.entries(facts()?.hands ?? {})
          .filter(([, by]) => by?.[myId()] !== undefined)
          .map(([id]) => id),
      ),
  );

  const onDone = (task: Task): void => {
    if (mode() === "solo") {
      setSolo((s) =>
        s === null || s.facts.done[task.id] !== undefined
          ? s
          : {
              ...s,
              facts: {
                ...s.facts,
                done: {
                  ...s.facts.done,
                  [task.id]: { by: ME, at: Date.now() },
                },
              },
            },
      );
      return;
    }
    const code = roomCode();
    if (code !== undefined) {
      // someone (or a helper) may have got it first - that's fine
      void writeDone(code, task.id).catch(() => undefined);
    }
  };

  /** a perfect streak: a shield boost (written like a finished task) */
  const onBoost = (id: string): void => {
    onDone({
      id,
      kind: "charge",
      station: "shields",
      at: 0,
      window: 0,
      word: "",
    });
  };

  /** my crew slot (the captain is 0) */
  const mySlot = (): number => {
    const s = setup();
    if (s === null || s.captain !== undefined) return 0;
    return Math.max(
      0,
      s.crew.findIndex((c) => c.uid === myId()),
    );
  };
  /** a station power: written like a finished task (w + slot + power + n) */
  const onPower = (kind: PowerKind): void => {
    const slot = mySlot();
    const used = Object.keys(facts()?.done ?? {}).filter((id) =>
      id.startsWith(`w${slot}`),
    ).length;
    const id = powerId(slot, kind, used);
    onDone({
      id,
      kind: "charge",
      station: "shields",
      at: 0,
      window: 0,
      word: "",
    });
  };
  /** my route vote at a stop (v + zone + option + slot) */
  const onVote = (task: Task): void => {
    const id = `v${task.id.slice(1, 3)}${mySlot()}`;
    onDone({ ...task, id });
  };

  const onHands = (task: Task): void => {
    if (mode() === "solo") {
      setSolo((s) =>
        s === null
          ? s
          : {
              ...s,
              facts: {
                ...s.facts,
                hands: {
                  ...s.facts.hands,
                  [task.id]: { ...s.facts.hands[task.id], [ME]: Date.now() },
                },
              },
            },
      );
      return;
    }
    const code = roomCode();
    if (code !== undefined) {
      void writeHands(code, task.id).catch(() => undefined);
    }
  };

  // the run is over: results and coins
  createEffect(() => {
    const v = view();
    const s = setup();
    if (v === null || s === null || !v.over || finished) return;
    finished = true;
    const mine = v.stats[myId()] ?? emptyStats();
    const score = shipScore({ view: v, mine });
    tracker.tick(v.t);
    const typing = tracker.report();
    const pets = myPetCounts(v, myId());
    const boss = BOSS_INFO[bossOf(s)];
    if (v.reason === "home") sfx.finish();
    const r = untrack(room);
    if (r !== null && r.hostUid === uid() && r.status === "playing") {
      void finishShipRoom(r.code).catch(() => undefined);
    }
    const awards = mode() === "together" ? shipAwards(s.crew, v.stats) : [];
    // coins and pets now: a Back tap during the pause used to cancel them
    setClaim("pending");
    setExtraNote(undefined);
    const notes: string[] = [];
    const note = (n: string): void => {
      notes.push(n);
      setExtraNote(notes.join(" "));
    };
    void claimMiniGameReward(GAME_ID, score, {
      pets,
      level: s.difficulty.label,
    }).then((c) => {
      setClaim(c);
      // a full row in the pet collection: a one-time chest
      const all = c.shipPets;
      if (all === undefined) return;
      const rows: ["common" | "rare", string[]][] = [
        ["common", PET_KINDS],
        ["rare", Object.values(RARE_PETS)],
      ];
      for (const [row, list] of rows) {
        if (untrack(hangar.state).rowsClaimed.includes(row)) continue;
        if (!list.every((k) => (all[k] ?? 0) >= 1)) continue;
        void claimShipCollection(row).then((coins) => {
          if (coins > 0) {
            note(
              `🎁 ${row === "rare" ? "Rare" : "Pet"} row complete! +${coins} coins!`,
            );
          }
        });
      }
    });
    const home = v.reason === "home";
    const galaxySector = runMission.sector;
    if (
      runMission.kind === "galaxy" &&
      galaxySector !== undefined &&
      home &&
      getAuthenticatedUser() !== null
    ) {
      const stars = shipStars(v);
      if (stars > (untrack(hangar.state).galaxyStars[galaxySector] ?? 0)) {
        void claimShipGalaxy(galaxySector, stars).then((r) => {
          if (r === null) return;
          note(
            r.coins > 0
              ? `🌌 Sector chest: +${r.coins} coins!`
              : `⭐ New sector best: ${stars} stars!`,
          );
        });
      }
    }
    if (
      runMission.kind === "daily" &&
      score > 0 &&
      getAuthenticatedUser() !== null
    ) {
      void submitDailyBest("dailyShip", day, score)
        .then((best) =>
          note(
            best
              ? "📅 New Daily Rescue best for your class!"
              : "📅 Score saved - your class has a higher one today.",
          ),
        )
        .catch(() => undefined);
    }
    resultTimer = setTimeout(() => {
      resultTimer = undefined;
      setResult({
        headline:
          v.reason === "home"
            ? `Home safe with ${v.pets} pets! 🎉`
            : "The ship needs repairs - back to base!",
        score,
        stars: runMission.kind === "galaxy" && !home ? 0 : shipStars(v),
        stats: [
          { label: "pets rescued", value: `🐾 ${v.pets}` },
          { label: "ship health", value: `❤️ ${v.hp}` },
          {
            label: "your jobs done",
            value: String(
              mine.dodges + mine.charges + mine.fixes + mine.rescues,
            ),
          },
          { label: "crew calls", value: `⚡ ${mine.hands}` },
          { label: "words per minute", value: String(typing.wpm) },
          { label: "accuracy", value: `${typing.accuracy}%` },
          ...(v.boss === undefined
            ? []
            : [
                {
                  label: boss.name,
                  value:
                    v.boss === "won" ? `${boss.emoji} sent off!` : "got away",
                },
              ]),
          ...(v.perfect ? [{ label: "medal", value: "🏅 Perfect crew!" }] : []),
          ...awards.map((a) => ({
            label: `${a.icon} ${a.title}`,
            value: `${a.names.join(" & ")} (${a.value})`,
          })),
        ],
      });
      setReport(typing);
      setPhase("result");
    }, RESULT_PAUSE_MS);
  });

  // ---------------------------------------------------------- solo
  const startSolo = (): void => {
    clearTimeout(resultTimer);
    resultTimer = undefined;
    finished = false;
    tracker = new TypingTracker();
    setResult(null);
    setReport(null);
    const m = mission();
    const sec = m === "galaxy" ? sector() : undefined;
    runMission =
      sec !== undefined
        ? { kind: "galaxy", sector: sec.id }
        : { kind: m === "daily" ? "daily" : "free" };
    const plan = m === "daily" ? dailyShipPlan(day) : undefined;
    setSolo({
      setup: {
        seed: plan?.seed ?? Math.floor(Math.random() * 2 ** 31),
        difficulty:
          m === "daily" ? shipDifficultyFor(DAILY_SHIP_LEVEL) : difficulty(),
        ...(plan !== undefined
          ? { firstZone: plan.firstZone, boss: plan.boss }
          : sec !== undefined
            ? { firstZone: sec.firstZone, boss: sec.boss }
            : {}),
        // you're the captain: every station is yours, helpers back you up
        crew: buildCrew([]),
        captain: ME,
        upgrades: myUpgrades(),
      },
      facts: { startAt: Date.now() + START_PAUSE_MS, done: {}, hands: {} },
    });
    setNow(Date.now());
    setPhase("playing");
  };

  // ---------------------------------------------------------- together
  const watchRoom = (code: string): void => {
    unsubscribeRoom?.();
    finished = false;
    tracker = new TypingTracker();
    setReport(null);
    setRoomCode(code);
    setPhase("lobby");
    void syncShipClock();
    unsubscribeRoom = subscribeShipRoom(code, (next) =>
      untrack(() => onRoom(next)),
    );
  };

  const onRoom = (next: ShipRoom | null): void => {
    if (next === null) {
      setRoom(null);
      setRoomCode(undefined);
      if (phase() !== "result") {
        setPhase("pick");
        showErrorNotification("The Rescue Ship room was closed");
      }
      return;
    }
    setRoom(next);
    if (next.status === "playing" && phase() === "lobby") {
      if (!roomCrew(next).some((c) => c.uid === uid())) {
        showErrorNotification("The ship left without you");
        void leaveRoom();
        setPhase("pick");
        return;
      }
      setNow(shipNow());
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
        await createShipRoom({
          difficultyLabel: difficulty().label,
          station: station(),
          upgrades: myUpgrades(),
          look: hangar.state().look,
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
      watchRoom(await joinShipRoom(joinCode(), station(), lv.roomLock));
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
    if (code !== undefined) await leaveShipRoom(code).catch(() => undefined);
  };

  const reset = (): void => {
    clearTimeout(resultTimer);
    resultTimer = undefined;
    finished = false;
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
    clearTimeout(resultTimer);
    void leaveRoom();
  });

  const lobbyPlayers = (): ShipRoom["players"][string][] =>
    Object.values(room()?.players ?? {}).sort(
      (a, b) => a.joinedAt - b.joinedAt,
    );
  const onlineCount = (): number =>
    lobbyPlayers().filter((p) => p.online).length;
  const takenByOthers = (): Set<Station | undefined> =>
    new Set(
      lobbyPlayers()
        .filter((p) => p.uid !== uid() && p.online)
        .map((p) => p.station),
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
                title="Rescue Ship"
                onClose={() => props.onClose()}
              />
            }
            footer={
              <Show
                when={mode() === "together"}
                fallback={
                  <GameSetupPrimaryAction
                    disabled={
                      !lv.ready() ||
                      (mission() === "galaxy" && sector() === undefined)
                    }
                    text={
                      mission() === "daily"
                        ? "Start the Daily Rescue!"
                        : mission() === "galaxy"
                          ? sector() === undefined
                            ? "Pick a sector"
                            : `Fly to ${sector()?.name ?? ""}!`
                          : "Launch the ship!"
                    }
                    onClick={startSolo}
                  />
                }
              >
                <GameMultiplayerRoomFooter
                  gameId={GAME_ID}
                  roomBusy={roomBusy()}
                  joinCode={joinCode()}
                  onJoinCodeChange={setJoinCode}
                  createDisabled={!lv.ready()}
                  onCreateRoom={() => void createRoom()}
                  onJoinRoom={() => void joinRoom()}
                  createLabel="Host a ship for friends"
                />
              </Show>
            }
          >
            <GameHowTo
              tips={[
                "🚀 Rescue lost pets",
                "⌨️ Type jobs to fly the ship",
                "🏠 Get home safe",
              ]}
            >
              <div class="mb-2 flex justify-center gap-2">
                <For each={["bunny", "pup", "kitty", "duck"] as const}>
                  {(p) => (
                    <img
                      src={PET_ART[p]}
                      alt=""
                      class="h-8 w-8 [image-rendering:pixelated]"
                    />
                  )}
                </For>
              </div>
              <ul class="grid gap-2 font-kid text-base text-text">
                <li>🚀 Fly through 3 random zones and rescue lost pets!</li>
                <Show
                  when={mode() === "together"}
                  fallback={
                    <li>
                      👩‍✈️ You are the captain - type ANY job: dodge, shields,
                      repairs, pets!
                    </li>
                  }
                >
                  <li>
                    👩‍🚀 Everyone has a station - and you swap jobs every zone!
                  </li>
                </Show>
                <li>⚡ 5 jobs with no mistakes = a shield boost.</li>
                <li>
                  🔋 Finish jobs to charge your station power, then type it: 🌀
                  warp, 💠 mega shield, 🤖 drone, 🧲 beam. Powers close together
                  = 🚀 HYPER JUMP!
                </li>
                <li>
                  🛰️ Near the end of a zone: vote for the next zone, and spend
                  ✨ stardust on repairs, shields or a power boost.
                </li>
                <li>🦊 Every zone hides a rare pet - collect them all!</li>
                <li>
                  🐋 A big space visitor blocks the way - type to send it off!
                </li>
                <li>🏠 Get home safe with as many pets as you can.</li>
              </ul>
            </GameHowTo>
            <GameSetupSection title="Play with">
              <SoloTogetherToggle
                mode={mode()}
                multiplayerUnlocked={props.multiplayerUnlocked === true}
                unlockHint={MULTIPLAYER_UNLOCK_HINT_GENERIC}
                onModeChange={setMode}
                soloLabel="captain + helpers"
                togetherLabel={`friends (up to ${CREW_SIZE})`}
              />
            </GameSetupSection>
            <Show when={mode() === "solo"}>
              <GameSetupSection title="Mission">
                <div class="grid grid-cols-3 gap-2 font-kid">
                  <For
                    each={
                      [
                        { id: "free", label: "🚀 Free flight" },
                        { id: "daily", label: "📅 Daily Rescue" },
                        { id: "galaxy", label: "🌌 Galaxy" },
                      ] as const
                    }
                  >
                    {(o) => (
                      <button
                        type="button"
                        class={cn(
                          "press-3d cursor-pointer rounded-xl p-2 text-sm font-bold",
                          mission() === o.id
                            ? "bg-main text-bg"
                            : "bg-sub-alt text-text hover:bg-text hover:text-bg",
                        )}
                        onClick={() => setMission(o.id)}
                      >
                        {o.label}
                      </button>
                    )}
                  </For>
                </div>
                <Show when={mission() === "daily"}>
                  <div class="grid gap-2 rounded-xl bg-sub-alt p-3 font-kid text-sm text-text">
                    <div>
                      The same flight for the whole school today -{" "}
                      {DAILY_SHIP_LEVEL} words. Your best score counts for your
                      class!
                    </div>
                    <DailyClassBoard collection="dailyShip" day={day} />
                  </div>
                </Show>
                <Show when={mission() === "galaxy"}>
                  <div class="grid gap-1.5 font-kid sm:grid-cols-2">
                    <For each={GALAXY}>
                      {(x) => {
                        const stars = (): number =>
                          hangar.state().galaxyStars[x.id] ?? 0;
                        return (
                          <button
                            type="button"
                            disabled={!sectorOpen(x)}
                            class={cn(
                              "flex items-center gap-2 rounded-xl p-2 text-left text-sm",
                              !sectorOpen(x)
                                ? "cursor-not-allowed bg-sub-alt/50 text-sub"
                                : sectorId() === x.id
                                  ? "cursor-pointer bg-main text-bg"
                                  : "cursor-pointer bg-sub-alt text-text hover:bg-text hover:text-bg",
                            )}
                            onClick={() => setSectorId(x.id)}
                          >
                            <span class="text-2xl">{x.emoji}</span>
                            <span class="grid flex-1">
                              <b>{x.name}</b>
                              <span class="text-xs opacity-80">
                                {sectorOpen(x)
                                  ? `${BOSS_INFO[x.boss].emoji} ${BOSS_INFO[x.boss].name}`
                                  : `🔒 Finish ${x.requiresName}`}
                              </span>
                            </span>
                            <span class="tracking-tight">
                              {"★".repeat(stars())}
                              <span class="opacity-40">
                                {"☆".repeat(3 - stars())}
                              </span>
                            </span>
                          </button>
                        );
                      }}
                    </For>
                    <div class="text-xs text-sub sm:col-span-2">
                      Get home safe for stars · 🎁 first clear +
                      {GALAXY_CHEST.clear} coins, ★★★ +{GALAXY_CHEST.stars}
                    </div>
                  </div>
                </Show>
              </GameSetupSection>
            </Show>
            <GameSetupSection title="Words">
              <Show
                when={!(mode() === "solo" && mission() === "daily")}
                fallback={
                  <div class="font-kid text-sm text-sub">
                    📅 Daily Rescue uses {DAILY_SHIP_LEVEL} words for everyone.
                  </div>
                }
              >
                <DifficultySegmented
                  options={SHIP_DIFFICULTIES}
                  lockedReason={lv.wordsLock}
                  selectedLabel={difficulty().label}
                  onSelect={(d) => setDifficulty(() => d)}
                />
              </Show>
            </GameSetupSection>
            <GameSetupSection title="Hangar">
              <ShipHangar state={hangar.state()} groupDone={lv.groupDone} />
            </GameSetupSection>
          </GamePickLayout>
        </Show>

        <Show when={phase() === "lobby"}>
          <GamePickLayout
            header={
              <GameModalHeader
                title="Rescue Ship"
                onClose={() => props.onClose()}
              />
            }
            footer={
              <div class="grid gap-2 font-kid">
                <Show
                  when={room()?.hostUid === uid()}
                  fallback={
                    <div class="text-center text-sub">
                      Waiting for the captain to launch…
                    </div>
                  }
                >
                  <GameSetupPrimaryAction
                    text="Launch the ship!"
                    disabled={onlineCount() < 2}
                    onClick={() => {
                      const r = room();
                      if (r !== null) void startShipRoom(r);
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
                  {shipDifficultyFor(room()?.difficultyLabel ?? "").label} words
                  · {lobbyPlayers().length}/{CREW_SIZE} crew · helpers run empty
                  stations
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
                    <Show when={player.station}>
                      {(st) => (
                        <span class="text-text">
                          {STATION_INFO[st()].emoji} {STATION_INFO[st()].name}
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
                <div class="mb-2 text-sm font-bold text-sub">Your station</div>
                <StationPicker
                  selected={room()?.players[uid() ?? ""]?.station ?? station()}
                  taken={takenByOthers()}
                  onSelect={(st) => {
                    setStation(st);
                    const code = roomCode();
                    if (code !== undefined) {
                      void setMyStation(code, st).catch(() => undefined);
                    }
                  }}
                />
              </div>
              <Show when={onlineCount() < 2}>
                <div class="text-center text-sub">
                  Waiting for crew to join… (need 2)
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
              <Show when={view()}>
                {(v) => (
                  <ShipGame
                    setup={s()}
                    tasks={tasks()}
                    view={v()}
                    myUid={myId()}
                    now={now()}
                    startAt={facts()?.startAt ?? 0}
                    myHands={myHands()}
                    tracker={tracker}
                    onDone={onDone}
                    onHands={onHands}
                    onBoost={onBoost}
                    onPower={onPower}
                    onVote={onVote}
                    look={
                      mode() === "solo"
                        ? hangar.state().look
                        : (room()?.look ?? "classic")
                    }
                  />
                )}
              </Show>
            )}
          </Show>
          <Show when={result()}>
            {(r) => (
              <GameResultOverlay
                result={r()}
                note={[claimNote(claim()), extraNote()]
                  .filter((n) => n !== undefined)
                  .join(" ")}
                onPlayAgain={mode() === "solo" ? startSolo : undefined}
                onExit={() => props.onClose()}
                extra={
                  <>
                    <PracticeWords words={report()?.hardest ?? []} />
                    <PetCollection claim={claim()} />
                  </>
                }
              />
            )}
          </Show>
        </Show>
      </GameModalFrame>
    </Show>
  );
}

function StationPicker(props: {
  selected: Station;
  taken?: Set<Station | undefined>;
  onSelect: (s: Station) => void;
}): JSXElement {
  return (
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <For each={STATIONS}>
        {(s) => {
          const taken = (): boolean => props.taken?.has(s) === true;
          return (
            <button
              type="button"
              disabled={taken()}
              class={cn(
                "press-3d grid cursor-pointer justify-items-center gap-1 rounded-xl p-3 text-center font-kid",
                props.selected === s
                  ? "bg-main text-bg"
                  : "bg-sub-alt text-text hover:bg-text hover:text-bg",
                taken() && "cursor-not-allowed opacity-40",
              )}
              onClick={() => props.onSelect(s)}
            >
              <span class="text-3xl">{STATION_INFO[s].emoji}</span>
              <span class="text-lg font-bold">{STATION_INFO[s].name}</span>
              <span class="text-xs leading-tight opacity-80">
                {taken() ? "taken" : STATION_INFO[s].blurb}
              </span>
            </button>
          );
        }}
      </For>
    </div>
  );
}

/** common pets, then the rare one from each zone */
const ALL_PETS = [...PET_KINDS, ...Object.values(RARE_PETS)];

const PET_NAMES: Record<string, string> = {
  fox: "space foxes (asteroids)",
  jelly: "jellies (goo cloud)",
  penguin: "penguins (ice comets)",
  owl: "owls (black hole)",
  dragon: "baby dragons (meteor storm)",
  bunny: "bunnies",
  pup: "pups",
  kitty: "kitties",
  hamster: "hamsters",
  duck: "ducks",
  turtle: "turtles",
};

/** All the pets I've ever rescued (comes back with the coin claim). */
function PetCollection(props: {
  claim: MiniGameClaim | "pending";
}): JSXElement {
  const pets = (): Record<string, number> | undefined =>
    props.claim === "pending" ? undefined : props.claim.shipPets;
  const total = (): number => {
    const all = pets() ?? {};
    let sum = 0;
    for (const k of ALL_PETS) sum += all[k] ?? 0;
    return sum;
  };
  return (
    <Show when={pets() !== undefined && total() > 0}>
      <div class="grid w-full gap-1">
        <div class="text-sm font-bold text-sub">
          🏠 Your pet collection ({total()} rescued)
        </div>
        <div class="flex flex-wrap justify-center gap-2">
          <For each={ALL_PETS}>
            {(k) => (
              <span
                class={cn(
                  "flex items-center gap-1 rounded-lg bg-sub-alt px-2 py-1 text-text",
                  (pets()?.[k] ?? 0) === 0 && "opacity-40",
                )}
                title={PET_NAMES[k]}
              >
                <img
                  src={PET_ART[k]}
                  alt={k}
                  class="h-7 w-7 [image-rendering:pixelated]"
                />
                <b class="tabular-nums">{pets()?.[k] ?? 0}</b>
              </span>
            )}
          </For>
          <Show when={(pets()?.["golden"] ?? 0) > 0}>
            <span class="flex items-center gap-1 rounded-lg bg-sub-alt px-2 py-1 font-bold text-text">
              🌟 golden <span class="tabular-nums">{pets()?.["golden"]}</span>
            </span>
          </Show>
        </div>
      </div>
    </Show>
  );
}
