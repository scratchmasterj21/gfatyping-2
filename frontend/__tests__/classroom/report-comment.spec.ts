import { describe, expect, it } from "vitest";

import {
  buildReportComment,
  CommentInput,
  firstNameOf,
} from "../../src/ts/classroom/report-comment";

const base = (
  row: Partial<CommentInput["row"]> = {},
  activity: Partial<CommentInput["activity"]> = {},
): CommentInput => ({
  row: {
    name: "AnnaTanaka",
    bestWpm: 23,
    bestAcc: 96,
    lessonsCompleted: 18,
    lessonStars: 38,
    streakMaxLength: 11,
    weakKeys: { q: 9, z: 7, p: 5, x: 1 },
    stuckLessons: [],
    ...row,
  },
  activity: {
    testsTaken: 18,
    avgWpm: 20,
    avgAcc: 94,
    timeTypingSeconds: 2700,
    goalTests: [],
    ...activity,
  },
  totalLessons: 50,
});

describe("automatic report comments", () => {
  it("uses the first name", () => {
    expect(firstNameOf("AnnaTanaka")).toBe("Anna");
    expect(firstNameOf("Ben Sato")).toBe("Ben");
    expect(firstNameOf("Cal")).toBe("Cal");
  });

  const all = (c: { well: string[]; next: string[] }): string =>
    [...c.well, ...c.next].join(" ");
  const goal = (wpm: number, acc: number, startWpm?: number) => ({
    goal: { meets: 15, exceeds: 20, acc: 90 },
    check: {
      status: (acc < 90 || wpm < 15
        ? "notYet"
        : wpm >= 20
          ? "exceeds"
          : "meets") as "notYet" | "meets" | "exceeds",
      tests: 3,
      wpm,
      acc,
      ...(startWpm !== undefined ? { startWpm } : {}),
    },
  });

  it("splits doing well and next steps", () => {
    const c = buildReportComment({ ...base(), goal: goal(22, 96, 15) });
    expect(c.well).toContain(
      "Anna has passed 18 of 50 lessons and reached the Silver certificate.",
    );
    expect(c.well).toContain(
      "Anna is typing above the grade goal - excellent!",
    );
    expect(all(c)).toContain("grew from 15 to 22 words per minute");
    expect(c.well).toContain("Accuracy is excellent.");
    expect(c.well).toContain("Practice this period was very consistent.");
    expect(all(c)).toContain("best streak of 11 days");
    expect(c.next).toContain("Next goal: the Gold certificate.");
    expect(all(c)).not.toMatch(/\b(he|she|his|her)\b/i);
  });

  it("gives accuracy advice and mentions stuck lessons", () => {
    const c = buildReportComment({
      ...base(
        {
          stuckLessons: [{ lessonId: "l7", name: "Pinky (q p)", attempts: 6 }],
        },
        { testsTaken: 3, timeTypingSeconds: 600 },
      ),
      goal: goal(16, 82),
    });
    expect(c.next.join(" ")).toContain("reach 90% accuracy");
    expect(c.next.join(" ")).toContain('"Pinky (q p)"');
    expect(c.next).toContain(
      "A little more regular practice will help progress faster.",
    );
  });

  it("asks for timed tests when there are none", () => {
    const c = buildReportComment({
      ...base(),
      goal: {
        goal: goal(0, 0).goal,
        check: { status: "none", tests: 0, wpm: 0, acc: 0 },
      },
    });
    expect(c.next.join(" ")).toContain("timed typing tests");
  });

  it("encourages a student who hasn't started", () => {
    const c = buildReportComment(
      base(
        {
          bestWpm: 0,
          bestAcc: 0,
          lessonsCompleted: 0,
          lessonStars: 0,
          streakMaxLength: 0,
          weakKeys: {},
        },
        { testsTaken: 0, timeTypingSeconds: 0 },
      ),
    );
    expect(c.well.join(" ")).toContain("just getting started");
    expect(c.next.join(" ")).toContain("10 minutes a day");
    expect(c.next).toContain("First goal: the Bronze certificate.");
    expect(all(c)).not.toContain("words per minute");
  });
});
