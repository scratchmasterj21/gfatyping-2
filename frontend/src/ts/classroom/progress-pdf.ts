import jsPDF from "jspdf";
import { autoTable } from "jspdf-autotable";

import { EMPTY_ACTIVITY, StudentActivity } from "./activity-report";
import { Assignment, LessonDetailRow, StudentProgressRow } from "./assignments";
import {
  CertificateLevel,
  earnedLevels,
  nextLevel,
  stillNeeds,
} from "./certificate-levels";
import {
  GOAL_STATUS_LABEL,
  GRADE_GOALS,
  GoalCheck,
  GoalStatus,
  GradeGoal,
  GradeGoals,
  checkGoal,
  goalForClass,
} from "../constants/grade-goals";
import { displayChar } from "./progress-format";
import { buildReportComment } from "./report-comment";

/**
 * Printable progress reports (A4 portrait) for parents and teachers.
 * Student report: an overview page (grade goal first, then lessons and
 * certificate level, practice this period, keys to practise and automatic
 * "doing well / next steps" comments) plus a lesson-by-lesson page. The class report
 * adds a summary page of the whole class in front.
 */

export type DateRange = { start: number; end: number };

type RGB = [number, number, number];

const SCHOOL = "Felice Tamamura International School";
const BRAND: RGB = [13, 105, 105];
const BRAND_LIGHT: RGB = [225, 241, 240];
const INK: RGB = [43, 33, 64];
const MUTED: RGB = [110, 110, 120];
const LINE: RGB = [215, 215, 222];
const CARD: RGB = [246, 245, 250];
const GOLD: RGB = [240, 180, 20];
const ORANGE: RGB = [214, 110, 40];
const ORANGE_LIGHT: RGB = [253, 236, 222];

const PAGE_W = 210;
const PAGE_H = 297;
const M = 14; // page margin
const CONTENT_W = PAGE_W - M * 2;

function formatDay(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDuration(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (seconds > 0 && m < 1) return "<1 min";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function formatName(name: string): string {
  if (name.includes(" ")) return name;
  return name.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/**
 * jspdf-autotable attaches `lastAutoTable` onto the doc as a runtime side
 * effect rather than returning it, and its types don't declare that - this
 * cast is the only way to know where a table ended.
 */
function getFinalY(doc: jsPDF, fallback: number): number {
  const withTable = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallback;
}

function setColor(doc: jsPDF, c: RGB): void {
  doc.setTextColor(c[0], c[1], c[2]);
}

// ---------------- building blocks ----------------

function pageHeader(doc: jsPDF, title: string): void {
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, PAGE_W, 26, "F");
  doc.setFillColor(...GOLD);
  doc.rect(0, 26, PAGE_W, 1.2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("GFA TYPING", M, 10);
  doc.setFontSize(17);
  doc.text(title, M, 19.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(SCHOOL, PAGE_W - M, 10, { align: "right" });
  doc.text("Keyboarding program", PAGE_W - M, 15, { align: "right" });
}

function sectionTitle(doc: jsPDF, y: number, text: string): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  setColor(doc, BRAND);
  doc.text(text.toUpperCase(), M, y);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(M, y + 2, PAGE_W - M, y + 2);
  return y + 8;
}

function kpiCards(
  doc: jsPDF,
  y: number,
  items: { value: string; label: string }[],
): number {
  const gap = 4;
  const w = (CONTENT_W - gap * (items.length - 1)) / items.length;
  const h = 22;
  items.forEach((item, i) => {
    const x = M + i * (w + gap);
    doc.setFillColor(...CARD);
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, y, w, h, 2.5, 2.5, "FD");
    doc.setFillColor(...BRAND);
    doc.rect(x, y + 3, 1.2, h - 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    setColor(doc, INK);
    doc.text(item.value, x + w / 2, y + 11, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setColor(doc, MUTED);
    doc.text(item.label.toUpperCase(), x + w / 2, y + 17, { align: "center" });
  });
  return y + h + 8;
}

/** Two-column label/value list. */
function factList(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  facts: [string, string][],
): number {
  let cy = y;
  for (const [label, value] of facts) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    setColor(doc, MUTED);
    doc.text(label, x, cy);
    doc.setFont("helvetica", "bold");
    setColor(doc, INK);
    doc.text(value, x + w, cy, { align: "right" });
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.15);
    doc.line(x, cy + 2, x + w, cy + 2);
    cy += 7;
  }
  return cy;
}

function progressBar(
  doc: jsPDF,
  y: number,
  fraction: number,
  left: string,
  right: string,
): number {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  setColor(doc, INK);
  doc.text(left, M, y);
  setColor(doc, MUTED);
  doc.text(right, PAGE_W - M, y, { align: "right" });
  const by = y + 3;
  doc.setFillColor(...BRAND_LIGHT);
  doc.roundedRect(M, by, CONTENT_W, 4, 2, 2, "F");
  const w = Math.max(0, Math.min(1, fraction)) * CONTENT_W;
  if (w > 0) {
    doc.setFillColor(...BRAND);
    doc.roundedRect(M, by, Math.max(w, 4), 4, 2, 2, "F");
  }
  return by + 11;
}

function keyChips(doc: jsPDF, y: number, keys: string[]): number {
  if (keys.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9.5);
    setColor(doc, MUTED);
    doc.text(
      "No tricky keys yet - more lesson practice will show which keys need work.",
      M,
      y,
    );
    return y + 8;
  }
  let x = M;
  for (const key of keys) {
    const label = displayChar(key);
    doc.setFont("courier", "bold");
    doc.setFontSize(12);
    const w = Math.max(10, doc.getTextWidth(label) + 6);
    doc.setFillColor(...CARD);
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, y - 5.5, w, 8.5, 1.5, 1.5, "FD");
    setColor(doc, INK);
    doc.text(label, x + w / 2, y, { align: "center" });
    x += w + 3;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setColor(doc, MUTED);
  doc.text("Keys with the most mistakes in lessons, worst first.", x + 3, y);
  return y + 10;
}

const STATUS_STYLE: Record<GoalStatus, { fill: RGB; text: RGB }> = {
  exceeds: { fill: GOLD, text: INK },
  meets: { fill: BRAND, text: [255, 255, 255] },
  notYet: { fill: ORANGE, text: [255, 255, 255] },
  none: { fill: CARD, text: MUTED },
};

/** Grade goal: status pill + speed bar, then speed / accuracy / growth cards. */
function goalBand(
  doc: jsPDF,
  y: number,
  check: GoalCheck,
  goal: GradeGoal,
): number {
  const label = GOAL_STATUS_LABEL[check.status];
  const style = STATUS_STYLE[check.status];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  const pw = Math.max(38, doc.getTextWidth(label) + 12);
  doc.setFillColor(...style.fill);
  doc.setDrawColor(...LINE);
  doc.roundedRect(M, y, pw, 12, 6, 6, check.status === "none" ? "FD" : "F");
  setColor(doc, style.text);
  doc.text(label, M + pw / 2, y + 7.8, { align: "center" });

  // speed bar: 0 .. a bit past "exceeds"
  const bx = M + pw + 8;
  const bw = PAGE_W - M - bx;
  const max = Math.max(goal.exceeds * 1.4, check.wpm * 1.05, 5);
  const at = (wpm: number): number => bx + Math.min(1, wpm / max) * bw;
  const barY = y + 5;
  doc.setFillColor(...BRAND_LIGHT);
  doc.roundedRect(bx, barY, bw, 4, 2, 2, "F");
  if (check.wpm > 0) {
    doc.setFillColor(...style.fill);
    doc.roundedRect(bx, barY, Math.max(4, at(check.wpm) - bx), 4, 2, 2, "F");
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  for (const [wpm, name] of [
    [goal.meets, "meets"],
    [goal.exceeds, "exceeds"],
  ] as const) {
    const x = at(wpm);
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.4);
    doc.line(x, barY - 1.5, x, barY + 5.5);
    setColor(doc, MUTED);
    doc.text(`${name} ${wpm}`, x, barY - 2.5, { align: "center" });
  }
  let cy = y + 19;

  if (check.status === "none") {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    setColor(doc, INK);
    doc.text(
      "No timed typing tests in this period yet - three short timed tests in class will show where things stand.",
      M,
      cy,
    );
    cy += 6;
  } else {
    const growth =
      check.startWpm === undefined
        ? undefined
        : Math.round(check.wpm) - Math.round(check.startWpm);
    cy = kpiCards(doc, cy - 2, [
      { value: `${Math.round(check.wpm)} wpm`, label: "Speed now" },
      {
        value: `${Math.round(check.acc)}%`,
        label: `Accuracy (goal ${goal.acc}%+)`,
      },
      {
        value:
          growth === undefined ? "-" : `${growth > 0 ? "+" : ""}${growth} wpm`,
        label:
          check.startWpm === undefined
            ? "Growth this period"
            : `Growth (from ${Math.round(check.startWpm)} wpm)`,
      },
    ]);
    cy -= 3;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  setColor(doc, MUTED);
  const from =
    check.tests === 0
      ? ""
      : `From the latest ${check.tests === 1 ? "timed test" : `${check.tests} timed tests`} in this period. `;
  doc.text(
    `${from}Grade goal: ${goal.meets} wpm meets, ${goal.exceeds} wpm exceeds, with ${goal.acc}%+ accuracy.`,
    M,
    cy,
  );
  return cy + 9;
}

/** "Doing well" / "Next steps" box. */
function commentBox(
  doc: jsPDF,
  y: number,
  comment: { well: string[]; next: string[] },
): number {
  const textW = CONTENT_W - 18;
  const lineH = 4.9;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const groups = [
    { title: "Doing well", color: BRAND, items: comment.well },
    { title: "Next steps", color: ORANGE, items: comment.next },
  ]
    .filter((g) => g.items.length > 0)
    .map((g) => ({
      ...g,
      items: g.items.map((s) => doc.splitTextToSize(s, textW) as string[]),
    }));
  const h =
    groups.reduce(
      (sum, g) =>
        sum + 7 + g.items.reduce((n, lines) => n + lines.length * lineH, 0),
      0,
    ) + 6;
  doc.setFillColor(...CARD);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, y - 2, CONTENT_W, h, 2, 2, "FD");
  let cy = y + 4;
  for (const g of groups) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    setColor(doc, g.color);
    doc.text(g.title.toUpperCase(), M + 6, cy);
    cy += 5.5;
    doc.setFont("helvetica", "normal");
    setColor(doc, INK);
    for (const lines of g.items) {
      doc.setFillColor(...g.color);
      doc.circle(M + 7.5, cy - 1.2, 0.8, "F");
      doc.text(lines, M + 11, cy, { lineHeightFactor: 1.45 });
      cy += lines.length * lineH;
    }
    cy += 1.5;
  }
  return y - 2 + h;
}

/** Filled circles for earned stars (out of 3). */
function drawStars(doc: jsPDF, x: number, y: number, stars: number): void {
  for (let i = 0; i < 3; i++) {
    const cx = x + i * 4.2;
    if (i < stars) {
      doc.setFillColor(...GOLD);
      doc.circle(cx, y, 1.5, "F");
    } else {
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.3);
      doc.circle(cx, y, 1.5, "S");
    }
  }
}

function levelLine(row: StudentProgressRow): {
  current?: CertificateLevel;
  next?: CertificateLevel;
} {
  const stats = {
    lessonsCompleted: row.lessonsCompleted,
    lessonStars: row.lessonStars,
    bestWpm: row.bestWpm,
  };
  return { current: earnedLevels(stats).at(-1), next: nextLevel(stats) };
}

// ---------------- pages ----------------

function addOverviewPage(
  doc: jsPDF,
  classId: string,
  row: StudentProgressRow,
  activity: StudentActivity,
  lessonDetails: LessonDetailRow[],
  assignments: Assignment[],
  range: DateRange,
  goals: GradeGoals,
): void {
  pageHeader(doc, "Student Progress Report");

  // student
  let y = 40;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  setColor(doc, INK);
  doc.text(formatName(row.name), M, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  setColor(doc, MUTED);
  doc.text(
    `Class ${row.classId ?? classId}   |   Report period: ${formatDay(range.start)} - ${formatDay(range.end)}`,
    M,
    y + 7,
  );

  // certificate badge (top right)
  const { current, next } = levelLine(row);
  const badge =
    current !== undefined
      ? `${current.name} - ${current.title}`
      : "Getting started";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  const bw = doc.getTextWidth(badge) + 10;
  doc.setFillColor(...BRAND_LIGHT);
  doc.roundedRect(PAGE_W - M - bw, y - 7, bw, 10, 5, 5, "F");
  setColor(doc, BRAND);
  doc.text(badge, PAGE_W - M - bw / 2, y - 0.6, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  setColor(doc, MUTED);
  doc.text("Certificate level", PAGE_W - M - bw / 2, y + 7, {
    align: "center",
  });
  y += 20;

  // 1. on track? grade goal from the latest timed tests in the period
  const goal = goalForClass(row.classId ?? classId, goals);
  const check =
    goal === undefined ? undefined : checkGoal(activity.goalTests, goal);
  if (goal !== undefined && check !== undefined) {
    y = sectionTitle(doc, y, "Grade goal");
    y = goalBand(doc, y, check, goal);
  }

  // 2. lessons
  const totalLessons = lessonDetails.length;
  y = sectionTitle(doc, y, "Lessons");
  y = progressBar(
    doc,
    y,
    totalLessons > 0 ? row.lessonsCompleted / totalLessons : 0,
    `${row.lessonsCompleted} of ${totalLessons} lessons passed   |   ${plural(row.lessonStars, "star")}`,
    totalLessons > 0
      ? `${Math.round((row.lessonsCompleted / Math.max(1, totalLessons)) * 100)}% complete`
      : "",
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  setColor(doc, INK);
  const levelText =
    next === undefined
      ? `Has reached the top certificate level (${current?.name ?? "Star"}). Outstanding work!`
      : `Next certificate: ${next.name} (${next.title}) - still to go: ${stillNeeds(
          next,
          {
            lessonsCompleted: row.lessonsCompleted,
            lessonStars: row.lessonStars,
            bestWpm: row.bestWpm,
          },
        )}.`;
  doc.text(doc.splitTextToSize(levelText, CONTENT_W) as string[], M, y);
  y += 6;
  if (row.stuckLessons.length > 0) {
    const stuck = row.stuckLessons
      .slice(0, 2)
      .map((l) => `${l.name} (${plural(l.attempts, "try")})`)
      .join(", ")
      .replace(/tr(y)s\)/g, "tries)");
    doc.setFont("helvetica", "bold");
    setColor(doc, ORANGE);
    doc.text("Needs practice:", M, y);
    const lw = doc.getTextWidth("Needs practice: ");
    doc.setFont("helvetica", "normal");
    setColor(doc, INK);
    doc.text(stuck, M + lw, y);
    y += 6;
  }
  y += 4;

  // 3. practice this period (no all-time totals here)
  const colW = (CONTENT_W - 10) / 2;
  const top = sectionTitle(doc, y, "Practice this period");
  const assignmentsDone = assignments.filter(
    (a) => row.assignmentStatus[a.id] === true,
  ).length;
  const leftEnd = factList(doc, M, top, colW, [
    ["Practice sessions", `${activity.testsTaken}`],
    [
      "Typing time (tests + lessons)",
      formatDuration(activity.timeTypingSeconds),
    ],
    [
      "Assignments done",
      assignments.length > 0
        ? `${assignmentsDone} of ${assignments.length}`
        : "-",
    ],
  ]);
  const rightEnd = factList(doc, M + colW + 10, top, colW, [
    ["Current streak", plural(row.streakLength, "day")],
    ["Best streak", plural(row.streakMaxLength, "day")],
    ["Last active", row.lastActive > 0 ? formatDay(row.lastActive) : "Not yet"],
  ]);
  y = Math.max(leftEnd, rightEnd) + 4;

  // 4. keys
  y = sectionTitle(doc, y, "Keys to practise");
  const keys = Object.entries(row.weakKeys)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k]) => k);
  y = keyChips(doc, y + 1, keys);

  // 5. automatic comments
  y = sectionTitle(doc, y + 2, "Teacher's comments");
  commentBox(
    doc,
    y,
    buildReportComment({
      row,
      activity,
      totalLessons,
      ...(goal !== undefined && check !== undefined
        ? { goal: { goal, check } }
        : {}),
    }),
  );
}

function addLessonPage(
  doc: jsPDF,
  row: StudentProgressRow,
  lessonDetails: LessonDetailRow[],
): void {
  doc.addPage();
  pageHeader(doc, "Lesson by Lesson");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  setColor(doc, INK);
  doc.text(formatName(row.name), M, 38);

  const attempted = lessonDetails.filter((l) => l.attempts > 0);
  const notStarted = lessonDetails.filter((l) => l.attempts === 0);
  const stuckIds = new Set(row.stuckLessons.map((l) => l.lessonId));
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  setColor(doc, MUTED);
  doc.text(
    `${attempted.length} lessons practised  |  ${lessonDetails.filter((l) => l.completed).length} passed  |  ${notStarted.length} not started yet  |  best speed ${row.bestWpm > 0 ? `${Math.round(row.bestWpm)} wpm` : "-"}`,
    M,
    44,
  );

  autoTable(doc, {
    startY: 49,
    margin: { left: M, right: M, top: 34, bottom: 18 },
    head: [
      [
        "Lesson",
        "Stars",
        "Best speed",
        "Best accuracy",
        "Tries",
        "Time",
        "Last practised",
      ],
    ],
    body:
      attempted.length > 0
        ? attempted.map((l) => [
            stuckIds.has(l.lessonId) ? `${l.name}  (needs practice)` : l.name,
            "",
            l.bestWpm > 0 ? `${Math.round(l.bestWpm)} wpm` : "-",
            l.bestAcc > 0 ? `${Math.round(l.bestAcc)}%` : "-",
            `${l.attempts}`,
            formatDuration(l.timeSpent),
            l.lastAt > 0 ? formatDay(l.lastAt) : "-",
          ])
        : [
            [
              {
                content: "No lessons practised yet.",
                colSpan: 7,
                styles: { halign: "center", textColor: MUTED },
              },
            ],
          ],
    theme: "plain",
    headStyles: {
      fillColor: BRAND,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
    },
    bodyStyles: { textColor: INK, fontSize: 8.5, cellPadding: 2 },
    alternateRowStyles: { fillColor: CARD },
    columnStyles: {
      0: { cellWidth: 58 },
      1: { cellWidth: 16 },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right" },
    },
    didParseCell: (data) => {
      if (data.section !== "body") return;
      const lesson = attempted[data.row.index];
      if (lesson !== undefined && stuckIds.has(lesson.lessonId)) {
        data.cell.styles.fillColor = ORANGE_LIGHT;
        if (data.column.index === 0) data.cell.styles.textColor = ORANGE;
      }
    },
    didDrawCell: (data) => {
      if (data.section !== "body" || data.column.index !== 1) return;
      const lesson = attempted[data.row.index];
      if (lesson === undefined) return;
      drawStars(
        doc,
        data.cell.x + 3.5,
        data.cell.y + data.cell.height / 2,
        lesson.stars,
      );
    },
  });

  let y = getFinalY(doc, 49) + 7;
  if (y < PAGE_H - 24) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    setColor(doc, MUTED);
    doc.text(
      "Stars: 1 = passed, 2 = good, 3 = excellent (speed and accuracy goals for the student's grade). Orange rows: tried 5+ times without passing yet.",
      M,
      y,
      { maxWidth: CONTENT_W },
    );
    y += 12;
  }

  // lessons still to come
  if (notStarted.length > 0 && y < PAGE_H - 40) {
    y = sectionTitle(doc, y, "Coming up next");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    setColor(doc, INK);
    const lines = doc.splitTextToSize(
      notStarted.map((l) => l.name).join("   |   "),
      CONTENT_W,
    ) as string[];
    const room = Math.floor((PAGE_H - 22 - y) / 5);
    const shown = lines.slice(0, Math.max(1, room));
    doc.text(shown, M, y, { lineHeightFactor: 1.5 });
    if (shown.length < lines.length) {
      doc.setFont("helvetica", "italic");
      setColor(doc, MUTED);
      doc.text("...and more", M, y + shown.length * 5);
    }
  }
}

function addClassSummaryPage(
  doc: jsPDF,
  classId: string,
  rows: StudentProgressRow[],
  range: DateRange,
  goals: GradeGoals,
  activityByUid: Record<string, StudentActivity>,
): void {
  pageHeader(doc, "Class Progress Summary");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  setColor(doc, INK);
  doc.text(`Class ${classId}`, M, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  setColor(doc, MUTED);
  doc.text(
    `${plural(rows.length, "student")}   |   Report period: ${formatDay(range.start)} - ${formatDay(range.end)}`,
    M,
    47,
  );

  // averages only over students who have typed, so new students don't
  // drag the class down
  const typed = rows.filter((r) => r.bestWpm > 0);
  const avg = (
    list: StudentProgressRow[],
    f: (r: StudentProgressRow) => number,
  ): number =>
    list.length === 0 ? 0 : list.reduce((n, r) => n + f(r), 0) / list.length;
  const yCards = kpiCards(doc, 56, [
    {
      value: `${Math.round(avg(typed, (r) => r.bestWpm))}`,
      label: "Avg best wpm",
    },
    {
      value: `${Math.round(avg(typed, (r) => r.bestAcc))}%`,
      label: "Avg accuracy",
    },
    {
      value: `${Math.round(avg(rows, (r) => r.lessonsCompleted))}`,
      label: "Avg lessons passed",
    },
    {
      value: `${rows.reduce((n, r) => n + r.lessonStars, 0)}`,
      label: "Class stars",
    },
  ]);

  const checks = new Map<string, GoalCheck>();
  for (const r of rows) {
    const goal = goalForClass(r.classId ?? classId, goals);
    if (goal === undefined) continue;
    checks.set(r.uid, checkGoal(activityByUid[r.uid]?.goalTests ?? [], goal));
  }
  const reached = [...checks.values()].filter(
    (c) => c.status === "meets" || c.status === "exceeds",
  ).length;
  const classGoal = goalForClass(classId, goals);
  let y = yCards;
  if (checks.size > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    setColor(doc, INK);
    doc.text(
      `${reached} of ${plural(checks.size, "student")} meet or exceed the grade goal`,
      M,
      y,
    );
    if (classGoal !== undefined) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      setColor(doc, MUTED);
      doc.text(
        `Goal: meets ${classGoal.meets} wpm, exceeds ${classGoal.exceeds} wpm, with ${classGoal.acc}%+ accuracy - from each student's latest 3 timed tests in the period.`,
        M,
        y + 5,
      );
    }
    y += 11;
  }

  const goalCell = (uid: string): string => {
    const c = checks.get(uid);
    if (c === undefined || c.status === "none") return "-";
    return `${GOAL_STATUS_LABEL[c.status].replace(" goal", "")} (${Math.round(c.wpm)})`;
  };
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, top: 34, bottom: 18 },
    head: [
      [
        "Student",
        "Best speed",
        "Accuracy",
        "Lessons",
        "Stars",
        "Grade goal",
        "Level",
        "Last active",
      ],
    ],
    body: rows.map((r) => [
      formatName(r.name),
      r.bestWpm > 0 ? `${Math.round(r.bestWpm)} wpm` : "-",
      r.bestWpm > 0 ? `${Math.round(r.bestAcc)}%` : "-",
      `${r.lessonsCompleted}`,
      `${r.lessonStars}`,
      goalCell(r.uid),
      levelLine(r).current?.name ?? "-",
      r.lastActive > 0 ? formatDay(r.lastActive) : "Not yet",
    ]),
    theme: "plain",
    headStyles: {
      fillColor: BRAND,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
    },
    bodyStyles: { textColor: INK, fontSize: 8.5, cellPadding: 2 },
    alternateRowStyles: { fillColor: CARD },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
      7: { halign: "right" },
    },
  });
}

/** Footer on every page: school, generated date, page N of M. */
function addFooters(doc: jsPDF): void {
  const total = doc.getNumberOfPages();
  const generated = formatDay(Date.now());
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(M, PAGE_H - 12, PAGE_W - M, PAGE_H - 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setColor(doc, MUTED);
    doc.text(`GFA Typing  |  ${SCHOOL}`, M, PAGE_H - 7);
    doc.text(`Generated ${generated}`, PAGE_W / 2, PAGE_H - 7, {
      align: "center",
    });
    doc.text(`Page ${p} of ${total}`, PAGE_W - M, PAGE_H - 7, {
      align: "right",
    });
  }
}

// ---------------- public ----------------

export type StudentReportInput = {
  classId: string;
  row: StudentProgressRow;
  activity: StudentActivity;
  lessonDetails: LessonDetailRow[];
  assignments: Assignment[];
  range: DateRange;
  /** school grade goals (defaults when left out) */
  goals?: GradeGoals;
};

/** One student's report: an overview page plus a lesson-by-lesson page. */
export function buildStudentReportPdf(input: StudentReportInput): jsPDF {
  const doc = new jsPDF();
  addOverviewPage(
    doc,
    input.classId,
    input.row,
    input.activity,
    input.lessonDetails,
    input.assignments,
    input.range,
    input.goals ?? GRADE_GOALS,
  );
  addLessonPage(doc, input.row, input.lessonDetails);
  addFooters(doc);
  return doc;
}

export type ClassReportInput = {
  classId: string;
  rows: StudentProgressRow[];
  activityByUid: Record<string, StudentActivity>;
  lessonDetailsByUid: Record<string, LessonDetailRow[]>;
  assignments: Assignment[];
  range: DateRange;
  goals?: GradeGoals;
  /** order of the summary table and the student pages (default name) */
  sort?: ReportSort;
};

export type ReportSort = "name" | "goal" | "speed" | "lessons";

const GOAL_RANK: Record<GoalStatus, number> = {
  exceeds: 3,
  meets: 2,
  notYet: 1,
  none: 0,
};

/** Students in report order; ties fall back to name. */
export function sortReportRows(
  rows: StudentProgressRow[],
  activityByUid: Record<string, StudentActivity>,
  classId: string,
  goals: GradeGoals,
  sort: ReportSort,
): StudentProgressRow[] {
  const check = (r: StudentProgressRow): GoalCheck | undefined => {
    const goal = goalForClass(r.classId ?? classId, goals);
    return goal === undefined
      ? undefined
      : checkGoal(activityByUid[r.uid]?.goalTests ?? [], goal);
  };
  const checks = new Map(rows.map((r) => [r.uid, check(r)]));
  const wpm = (r: StudentProgressRow): number => checks.get(r.uid)?.wpm ?? 0;
  const byName = (a: StudentProgressRow, b: StudentProgressRow): number =>
    a.name.localeCompare(b.name);
  const key = (r: StudentProgressRow): number[] => {
    switch (sort) {
      case "goal":
        return [GOAL_RANK[checks.get(r.uid)?.status ?? "none"], wpm(r)];
      case "speed":
        return [wpm(r)];
      case "lessons":
        return [r.lessonsCompleted, r.lessonStars];
      case "name":
        return [];
    }
  };
  return [...rows].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++) {
      const d = (kb[i] ?? 0) - (ka[i] ?? 0);
      if (d !== 0) return d;
    }
    return byName(a, b);
  });
}

/** A class summary page, then 2 pages per student, as one PDF. */
export function buildClassReportPdf(input: ClassReportInput): jsPDF {
  const doc = new jsPDF();
  const goals = input.goals ?? GRADE_GOALS;
  const rows = sortReportRows(
    input.rows,
    input.activityByUid,
    input.classId,
    goals,
    input.sort ?? "name",
  );
  addClassSummaryPage(
    doc,
    input.classId,
    rows,
    input.range,
    goals,
    input.activityByUid,
  );
  for (const row of rows) {
    doc.addPage();
    addOverviewPage(
      doc,
      input.classId,
      row,
      input.activityByUid[row.uid] ?? EMPTY_ACTIVITY,
      input.lessonDetailsByUid[row.uid] ?? [],
      input.assignments,
      input.range,
      goals,
    );
    addLessonPage(doc, row, input.lessonDetailsByUid[row.uid] ?? []);
  }
  addFooters(doc);
  return doc;
}
