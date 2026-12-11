import type { ActivityDays } from "../classroom/activity";
import { User, UserProfileDetails } from "@monkeytype/schemas/users";
import { getDefaultConfig } from "./default-config";
import { Mode } from "@monkeytype/schemas/shared";
import { Result } from "@monkeytype/schemas/results";
import { Difficulty, FunboxName } from "@monkeytype/schemas/configs";
import {
  ModifiableTestActivityCalendar,
  TestActivityCalendar,
} from "../elements/test-activity-calendar";
import { Language } from "@monkeytype/schemas/languages";

export type SnapshotResult<M extends Mode> = Omit<
  Result<M>,
  | "bailedOut"
  | "blindMode"
  | "lazyMode"
  | "difficulty"
  | "funbox"
  | "language"
  | "numbers"
  | "punctuation"
  | "quoteLength"
  | "restartCount"
  | "incompleteTestSeconds"
  | "afkDuration"
  | "tags"
> & {
  bailedOut: boolean;
  blindMode: boolean;
  lazyMode: boolean;
  difficulty: Difficulty;
  funbox: FunboxName[];
  language: Language;
  numbers: boolean;
  punctuation: boolean;
  quoteLength: number;
  restartCount: number;
  incompleteTestSeconds: number;
  afkDuration: number;
  tags: string[];
  //calculated values
  words: number;
  timeTyping: number;
  dayTimestamp: number;
};

export type Snapshot = Omit<
  User,
  | "timeTyping"
  | "startedTests"
  | "completedTests"
  | "profileDetails"
  | "streak"
  | "resultFilterPresets"
  | "tags"
  | "customThemes"
  | "xp"
  | "testActivity"
> & {
  typingStats: {
    timeTyping: number;
    startedTests: number;
    completedTests: number;
  };
  details?: UserProfileDetails;
  avatarUrl?: string;
  inboxUnreadSize: number;
  streak: number;
  maxStreak: number;
  isPremium: boolean;
  streakHourOffset?: number;
  classId?: string;
  /** "teacher": a staff account - skips student rules, left out of class stats */
  role?: "teacher";
  /** the admin took this student off every ranking (classroom/roles.ts) */
  rankHidden?: boolean;
  /** per-day lesson/game activity (see classroom/activity.ts) */
  activityDays?: ActivityDays;
  /** correct words typed ever (the word garden; api/submit-result) */
  typedWords?: number;
  /** class race wins (written by the teacher's race host) */
  raceWins?: number;
  /** Class Championships won (written by the teacher's host page) */
  championWins?: number;
  xp: number;
  testActivity?: ModifiableTestActivityCalendar;
  testActivityByYear?: { [key: string]: TestActivityCalendar };
};

const defaultSnap = {
  personalBests: {
    time: {},
    words: {},
    quote: {},
    zen: {},
    custom: {},
  },
  name: "",
  email: "",
  uid: "",
  isPremium: false,
  config: getDefaultConfig(),
  banned: undefined,
  verified: undefined,
  lbMemory: { time: { 15: { english: 0 }, 60: { english: 0 } } },
  typingStats: {
    timeTyping: 0,
    startedTests: 0,
    completedTests: 0,
  },
  quoteRatings: undefined,
  quoteMod: false,
  favoriteQuotes: {},
  addedAt: 0,
  xp: 0,
  inboxUnreadSize: 0,
  streak: 0,
  maxStreak: 0,
  streakHourOffset: undefined,
  allTimeLbs: {
    time: {
      15: { english: { count: 0, rank: 0 } },
      60: { english: { count: 0, rank: 0 } },
    },
  },
} as Snapshot;

export function getDefaultSnapshot(): Snapshot {
  return structuredClone(defaultSnap);
}
