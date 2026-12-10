import { GRADES, Grade, gradeOf } from "./classes";

export type GradeGoal = {
  /** wpm that meets the grade goal */
  meets: number;
  /** wpm that exceeds it */
  exceeds: number;
  /** minimum accuracy percent for meets / exceeds */
  acc: number;
};

export type GradeGoals = Record<Grade, GradeGoal>;

/**
 * Default typing goals per grade, set for one computer class a week with
 * some home practice. Staff can change them (schoolConfig/lessonSettings
 * gradeGoals).
 */
export const GRADE_GOALS: GradeGoals = {
  G1: { meets: 3, exceeds: 5, acc: 85 },
  G2: { meets: 5, exceeds: 10, acc: 85 },
  G3: { meets: 10, exceeds: 15, acc: 90 },
  G4: { meets: 15, exceeds: 20, acc: 90 },
  G5: { meets: 20, exceeds: 25, acc: 90 },
  G6: { meets: 25, exceeds: 35, acc: 90 },
};

const num = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max
    ? Math.round(v)
    : undefined;

/** Stored goals over the defaults; bad or missing values fall back. */
export function parseGradeGoals(raw: unknown): GradeGoals {
  const out = { ...GRADE_GOALS };
  if (raw === null || typeof raw !== "object") return out;
  for (const g of GRADES) {
    const v = (raw as Record<string, unknown>)[g];
    if (v === null || typeof v !== "object") continue;
    const r = v as Record<string, unknown>;
    const meets = num(r["meets"], 0, 200) ?? out[g].meets;
    const exceeds = Math.max(
      meets,
      num(r["exceeds"], 0, 200) ?? out[g].exceeds,
    );
    const acc = num(r["acc"], 0, 100) ?? out[g].acc;
    out[g] = { meets, exceeds, acc };
  }
  return out;
}

/** Goal for a student's class id (e.g. "G3A" -> grade G3). */
export function goalForClass(
  classId: string | null | undefined,
  goals: GradeGoals = GRADE_GOALS,
): GradeGoal | undefined {
  if (classId === undefined || classId === null || classId === "") {
    return undefined;
  }
  return goals[gradeOf(classId) as Grade];
}

/** A finished timed test as stored in users/{uid}/results. */
export type GoalTest = { wpm: number; acc: number; timestamp: number };

/** Standard timed test: time mode, English, no funbox, not bailed out. */
export function isGoalTest(r: {
  mode?: unknown;
  language?: unknown;
  funbox?: unknown;
  bailedOut?: unknown;
}): boolean {
  if (r.mode !== "time" || r.bailedOut === true) return false;
  if (typeof r.language === "string" && !r.language.startsWith("english")) {
    return false;
  }
  const fb = r.funbox;
  if (Array.isArray(fb) && fb.length > 0) return false;
  if (typeof fb === "string" && fb !== "" && fb !== "none") return false;
  return true;
}

export const GOAL_TEST_COUNT = 3;

export type GoalStatus = "none" | "notYet" | "meets" | "exceeds";

export type GoalCheck = {
  status: GoalStatus;
  /** how many tests the check used (0 to 3) */
  tests: number;
  /** middle speed / accuracy of the latest tests */
  wpm: number;
  acc: number;
  /** middle speed of the first tests, when there are more than 3 */
  startWpm?: number;
};

function middle(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
}

/**
 * Goal check from the latest 3 timed tests (middle value, so one lucky or
 * bad run doesn't decide it). Growth compares with the first 3 tests.
 */
export function checkGoal(tests: GoalTest[], goal: GradeGoal): GoalCheck {
  const sorted = [...tests].sort((a, b) => a.timestamp - b.timestamp);
  const latest = sorted.slice(-GOAL_TEST_COUNT);
  if (latest.length === 0) return { status: "none", tests: 0, wpm: 0, acc: 0 };
  // whole numbers, so the status always matches the numbers shown
  // (19.6 wpm shows as 20 and counts as 20)
  const wpm = Math.round(middle(latest.map((t) => t.wpm)));
  const acc = Math.round(middle(latest.map((t) => t.acc)));
  const accOk = acc >= goal.acc;
  const status: GoalStatus =
    accOk && wpm >= goal.exceeds
      ? "exceeds"
      : accOk && wpm >= goal.meets
        ? "meets"
        : "notYet";
  const check: GoalCheck = { status, tests: latest.length, wpm, acc };
  if (sorted.length > GOAL_TEST_COUNT) {
    check.startWpm = Math.round(
      middle(sorted.slice(0, GOAL_TEST_COUNT).map((t) => t.wpm)),
    );
  }
  return check;
}

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  none: "No timed tests yet",
  notYet: "Not yet",
  meets: "Meets goal",
  exceeds: "Exceeds goal",
};
