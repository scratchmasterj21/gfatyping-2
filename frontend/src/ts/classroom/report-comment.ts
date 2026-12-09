import type { GoalCheck, GradeGoal } from "../constants/grade-goals";
import type { StudentActivity } from "./activity-report";
import type { StudentProgressRow } from "./assignments";
import { earnedLevels, nextLevel } from "./certificate-levels";

/**
 * The automatic "Teacher's comments" on a progress report, split into
 * "Doing well" and "Next steps". Short, friendly sentences with few numbers
 * (the numbers are already on the page). Speed comes from the grade goal
 * check (latest timed tests) so it matches the speed shown on the report.
 * Pure, so it's easy to test. Uses the first name only and no pronouns.
 */

export type CommentInput = {
  row: Pick<
    StudentProgressRow,
    | "name"
    | "bestWpm"
    | "bestAcc"
    | "lessonsCompleted"
    | "lessonStars"
    | "streakMaxLength"
    | "weakKeys"
    | "stuckLessons"
  >;
  activity: StudentActivity;
  totalLessons: number;
  /** grade goal and its check, when the student has a grade */
  goal?: { goal: GradeGoal; check: GoalCheck };
};

export type ReportComment = { well: string[]; next: string[] };

/** "Ann Smith" -> "Ann"; usernames like "AnnSmith" -> "Ann". */
export function firstNameOf(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? name;
  return first.replace(/^([A-Z][a-z]+)[A-Z].*$/, "$1");
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function buildReportComment(input: CommentInput): ReportComment {
  const { row, activity, totalLessons } = input;
  const name = firstNameOf(row.name);
  const well: string[] = [];
  const next: string[] = [];

  // lessons
  const level = earnedLevels(row).at(-1);
  if (row.lessonsCompleted > 0) {
    const of = totalLessons > 0 ? ` of ${totalLessons}` : "";
    well.push(
      level !== undefined
        ? `${name} has passed ${row.lessonsCompleted}${of} lessons and reached the ${level.name} certificate.`
        : `${name} has passed ${row.lessonsCompleted}${of} lessons.`,
    );
  }

  // grade goal: speed and accuracy from the latest timed tests
  const g = input.goal;
  const check = g?.check;
  if (g !== undefined && check !== undefined && check.status !== "none") {
    const grew =
      check.startWpm !== undefined && check.wpm - check.startWpm >= 2;
    if (check.status === "exceeds") {
      well.push(`${name} is typing above the grade goal - excellent!`);
    } else if (check.status === "meets") {
      well.push(`${name} meets the grade goal.`);
    }
    if (grew) {
      well.push(
        `Speed grew from ${Math.round(check.startWpm ?? 0)} to ${Math.round(check.wpm)} words per minute this period.`,
      );
    }
    if (check.acc >= 95) well.push("Accuracy is excellent.");
    else if (check.acc >= g.goal.acc) well.push("Accuracy is good.");
    if (check.status === "notYet") {
      next.push(
        check.acc < g.goal.acc
          ? `Type more carefully to reach ${g.goal.acc}% accuracy - correct keys first, speed will follow.`
          : `Build speed toward the grade goal of ${g.goal.meets} words per minute with regular practice.`,
      );
    }
  } else if (g !== undefined) {
    next.push("Take a few timed typing tests so we can check the grade goal.");
  }

  // habits
  const minutes = Math.round(activity.timeTypingSeconds / 60);
  if (activity.testsTaken >= 15 || minutes >= 60) {
    well.push("Practice this period was very consistent.");
  }
  if (row.streakMaxLength >= 7) {
    well.push(
      `A best streak of ${row.streakMaxLength} days shows great commitment.`,
    );
  }
  if (activity.testsTaken === 0) {
    next.push(
      "Short, regular practice (about 10 minutes a day) would make a big difference.",
    );
  } else if (activity.testsTaken < 15 && minutes < 60) {
    next.push("A little more regular practice will help progress faster.");
  }

  // stuck lessons
  const stuck = row.stuckLessons.slice(0, 2).map((l) => `"${l.name}"`);
  if (stuck.length > 0) {
    next.push(
      `Keep trying ${joinList(stuck)} slowly and carefully - it will click.`,
    );
  }

  // next certificate
  const nextLvl = nextLevel(row);
  if (nextLvl === undefined) {
    well.push(`${name} has reached the highest certificate level!`);
  } else {
    next.push(
      row.lessonsCompleted > 0
        ? `Next goal: the ${nextLvl.name} certificate.`
        : `First goal: the ${nextLvl.name} certificate.`,
    );
  }

  if (well.length === 0) {
    well.push(`${name} is just getting started with the typing lessons.`);
  }
  return { well, next };
}
