import {
  DataSnapshot,
  DatabaseReference,
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  set,
  update,
} from "firebase/database";

import {
  getAuthenticatedUser,
  getRealtimeDb,
  trackRealtimeListener,
} from "../../firebase";
import { serverClockNow, watchServerClock } from "../shared/server-clock";

export type RacerPlayer = {
  uid: string;
  name: string;
  joinedAt: number;
  online: boolean;
  progress: number;
  wpm: number;
  accuracy: number;
  /** done racing: reached the line OR their time ran out */
  finished: boolean;
  /** local clock - device clocks differ, don't rank by this */
  finishedAt: number;
  /** actually typed the whole passage */
  completed?: boolean;
  /** ms from their own race start to the end of their race */
  raceMs?: number;
  /** last emoji reaction */
  react?: { e: string; at: number };
};

export type RacerRoom = {
  code: string;
  hostUid: string;
  status: "lobby" | "countdown" | "playing" | "finished";
  createdAt: number;
  startAt?: number;
  durationSec: 30 | 60;
  targetChars: number;
  wordListLabel: string;
  /** lesson / group id of the word list (rooms made before it: none) */
  wordListId?: string;
  words: string[];
  players: Record<string, RacerPlayer>;
  /** race number (rematches count up) */
  round?: number;
  /** race wins per player across rematches (best of 3) */
  series?: Record<string, number>;
  /** computer racers filling empty spots this race */
  bots?: number;
  /** this race's word order / track */
  seed?: number;
};

/** Emoji reactions players can send. */
export const RACER_REACTIONS = ["👍", "😂", "😮", "🔥", "🏎️", "👏"];
/** Rooms fill up to this many racers with computer racers. */
export const FILL_TO = 4;
/** A series is won with this many race wins. */
export const SERIES_WINS = 2;

/** Same words for everyone, shuffled by this race's seed. */
export function raceWords(room: RacerRoom): string[] {
  const words = [...(room.words ?? [])];
  let a = (room.seed ?? 1) >>> 0 || 1;
  const rng = (): number => {
    a = (a * 1103515245 + 12345) >>> 0;
    return a / 4294967296;
  };
  if (room.seed !== undefined) {
    for (let i = words.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [words[i], words[j]] = [words[j] as string, words[i] as string];
    }
  }
  return words;
}

const MAX_PLAYERS = 8;

function roomRef(code: string): DatabaseReference {
  return ref(getRealtimeDb(), `racerRooms/${code}`);
}

function playerRef(code: string, uid: string): DatabaseReference {
  return ref(getRealtimeDb(), `racerRooms/${code}/players/${uid}`);
}

function currentUser(): { uid: string; name: string } {
  const user = getAuthenticatedUser();
  if (user === null) throw new Error("Sign in to race together");
  return { uid: user.uid, name: user.displayName ?? "Student" };
}

function newPlayer(): RacerPlayer {
  const user = currentUser();
  return {
    uid: user.uid,
    name: user.name,
    joinedAt: Date.now(),
    online: true,
    progress: 0,
    wpm: 0,
    accuracy: 100,
    finished: false,
    finishedAt: 0,
  };
}

function readRoom(snapshot: DataSnapshot): RacerRoom | null {
  return snapshot.exists() ? (snapshot.val() as RacerRoom) : null;
}

export async function createRacerRoom(input: {
  durationSec: 30 | 60;
  wordListLabel: string;
  /** lesson / group id of the word list (rooms made before it: none) */
  wordListId?: string;
  words: string[];
}): Promise<string> {
  watchServerClock();
  const player = newPlayer();
  const words = input.words
    .filter((word) => word.length > 0 && word.length <= 60)
    .slice(0, 200);
  if (words.length === 0) throw new Error("The word list is empty");
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const result = await runTransaction(roomRef(code), (existing) => {
      if (existing !== null) return;
      return {
        code,
        hostUid: player.uid,
        status: "lobby",
        createdAt: Date.now(),
        durationSec: input.durationSec,
        targetChars: input.durationSec === 30 ? 100 : 200,
        wordListLabel: input.wordListLabel,
        ...(input.wordListId === undefined
          ? {}
          : { wordListId: input.wordListId }),
        words,
        players: { [player.uid]: player },
      } satisfies RacerRoom;
    });
    if (result.committed) {
      await onDisconnect(playerRef(code, player.uid)).update({ online: false });
      // A lobby only its host can start is useless once the host drops -
      // delete it then (cancelled in startRacerRoom once the game begins).
      await onDisconnect(roomRef(code)).remove();
      return code;
    }
  }
  throw new Error("Could not create a room. Try again.");
}

export async function joinRacerRoom(
  rawCode: string,
  /** why I can't join (e.g. easier than my level) */
  check?: (room: RacerRoom) => string | undefined,
): Promise<string> {
  watchServerClock();
  const code = rawCode.trim();
  const player = newPlayer();
  const room = readRoom(await get(roomRef(code)));
  if (room === null) throw new Error("Room not found");
  const why = check?.(room);
  if (why !== undefined) throw new Error(why);
  if (room.status !== "lobby") throw new Error("That race has already started");
  if (
    Object.keys(room.players ?? {}).length >= MAX_PLAYERS &&
    room.players[player.uid] === undefined
  ) {
    throw new Error("That room is full");
  }
  await set(playerRef(code, player.uid), player);
  await onDisconnect(playerRef(code, player.uid)).update({ online: false });
  return code;
}

export function subscribeRacerRoom(
  code: string,
  callback: (room: RacerRoom | null) => void,
): () => void {
  return trackRealtimeListener(
    onValue(roomRef(code), (snapshot) => callback(readRoom(snapshot))),
  );
}

export async function startRacerRoom(
  code: string,
  onlineCount: number,
): Promise<void> {
  // The game is under way: keep the room if the host drops now. Cancelling
  // also clears the host's own presence hook, so set that one again.
  await onDisconnect(roomRef(code)).cancel();
  const host = getAuthenticatedUser();
  if (host !== null) {
    await onDisconnect(playerRef(code, host.uid)).update({ online: false });
  }
  await update(roomRef(code), {
    status: "countdown",
    startAt: serverClockNow() + 3000,
    round: 1,
    bots: Math.max(0, FILL_TO - onlineCount),
    seed: Math.floor(Math.random() * 2 ** 31),
  });
}

/** Host: race again with the same players (series keeps counting). */
export async function rematchRacerRoom(room: RacerRoom): Promise<void> {
  const players: Record<string, RacerPlayer> = {};
  for (const [uid, p] of Object.entries(room.players ?? {})) {
    if (!p.online) continue;
    players[uid] = {
      uid,
      name: p.name,
      joinedAt: p.joinedAt,
      online: true,
      progress: 0,
      wpm: 0,
      accuracy: 100,
      finished: false,
      finishedAt: 0,
    };
  }
  const n = Object.keys(players).length;
  await update(roomRef(room.code), {
    players,
    status: "countdown",
    startAt: serverClockNow() + 3000,
    round: (room.round ?? 1) + 1,
    bots: Math.max(0, FILL_TO - n),
    seed: Math.floor(Math.random() * 2 ** 31),
    // a won series starts over
    series: seriesOver(room.series) ? {} : (room.series ?? {}),
  });
}

export const seriesOver = (
  series: Record<string, number> | undefined,
): boolean => Object.values(series ?? {}).some((w) => w >= SERIES_WINS);

export async function sendRacerReaction(
  code: string,
  e: string,
): Promise<void> {
  const user = currentUser();
  await update(playerRef(code, user.uid), { react: { e, at: Date.now() } });
}

export async function markRacerRoomPlaying(code: string): Promise<void> {
  await update(roomRef(code), { status: "playing" });
}

/** Host: everyone's done - the winner gets a series point. */
export async function finishRacerRoom(
  code: string,
  winnerUid: string | undefined,
  series: Record<string, number> | undefined,
): Promise<void> {
  const next = { ...series };
  if (winnerUid !== undefined) next[winnerUid] = (next[winnerUid] ?? 0) + 1;
  await update(roomRef(code), { status: "finished", series: next });
}

export async function updateRacerPlayer(
  code: string,
  stats: Pick<RacerPlayer, "progress" | "wpm" | "accuracy" | "finished"> &
    Pick<Partial<RacerPlayer>, "completed" | "raceMs">,
): Promise<void> {
  const user = currentUser();
  await update(playerRef(code, user.uid), {
    progress: Math.max(0, Math.min(1, stats.progress)),
    wpm: Math.max(0, stats.wpm),
    accuracy: Math.max(0, Math.min(100, stats.accuracy)),
    finished: stats.finished,
    finishedAt: stats.finished ? serverClockNow() : 0,
    completed: stats.completed === true,
    raceMs: Math.max(0, Math.round(stats.raceMs ?? 0)),
    online: true,
  });
}

export async function leaveRacerRoom(code: string): Promise<void> {
  const user = getAuthenticatedUser();
  if (user === null) return;
  const room = readRoom(await get(roomRef(code)));
  if (room?.hostUid === user.uid) await remove(roomRef(code));
  else await remove(playerRef(code, user.uid));
}
