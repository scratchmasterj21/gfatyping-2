import {
  collection,
  CollectionReference,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";

import type { EquippedAvatar } from "../avatar/avatar-state";
import { equippedFromDoc } from "../avatar/equipped-from-doc";
import { gradeOf } from "../constants/classes";
import { getAuthenticatedUser, getDb } from "../firebase";
import { lessonDisplayName } from "../lessons/lesson-display-name";
import { lessonOrder } from "../lessons/lessons-data";
import { bestWpm, StoredUserDoc } from "./classroom";
import { withoutTeachers } from "./roles";
import { LessonMark } from "./certificate-levels";

export type ContentScope = "class" | "grade" | "school";
/** Assignments (unlike word lists/passages) can also target a single student. */
export type AssignmentScope = ContentScope | "student";
export type ContentType = "lesson" | "wordlist" | "passage";

export type ReadingPassage = {
  id: string;
  title: string;
  text: string;
  scope: ContentScope;
  classId?: string;
  grade?: string;
  createdAt: number;
  createdBy: string;
};

export type WordList = {
  id: string;
  title: string;
  text: string;
  scope: ContentScope;
  classId?: string;
  grade?: string;
  createdAt: number;
  createdBy: string;
};

export type Assignment = {
  id: string;
  title: string;
  scope: AssignmentScope;
  classId?: string;
  grade?: string;
  /** Only set when scope === "student". */
  studentUid?: string;
  contentType: ContentType;
  lessonId?: string;
  wordListId?: string;
  passageId?: string;
  dueAt?: number;
  createdAt: number;
  createdBy: string;
};

/** Progress-key prefixes so the dashboard can tell content types apart. */
export const ASSIGNMENT_PREFIX = "assign:";
export const WORDLIST_PREFIX = "wl:";
export const PASSAGE_PREFIX = "passage:";

function wordListsCol(): CollectionReference {
  return collection(getDb(), "wordLists");
}

function assignmentsCol(): CollectionReference {
  return collection(getDb(), "assignments");
}

function passagesCol(): CollectionReference {
  return collection(getDb(), "readingPassages");
}

/** Drop undefined keys so Firestore writes don't fail. */
export function clean<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

/** Split text into typing tokens (whitespace separated, preserves punctuation). */
export function wordListTokens(text: string): string[] {
  return text
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0);
}

export const passageTokens = wordListTokens;

/**
 * Whether an item scoped to (scope/classId/grade/studentUid) applies to a
 * given student. `uid` is only needed for assignments/announcements, which
 * can also be scoped to a single student - word lists/passages never use
 * that scope, so they can omit it.
 */
export function appliesToClass(
  item: {
    scope: AssignmentScope;
    classId?: string;
    grade?: string;
    studentUid?: string;
  },
  classId: string,
  uid?: string,
): boolean {
  if (item.scope === "student") return item.studentUid === uid;
  if (item.scope === "school") return true;
  if (item.scope === "grade") return item.grade === gradeOf(classId);
  return item.classId === classId;
}

// ---------------------------------------------------------------------------
// Word lists (admin CRUD + student reads)
// ---------------------------------------------------------------------------

export async function createWordList(input: {
  title: string;
  text: string;
  scope: ContentScope;
  classId?: string;
  grade?: string;
}): Promise<void> {
  const ref = doc(wordListsCol());
  const createdBy = getAuthenticatedUser()?.uid ?? "";
  await setDoc(
    ref,
    clean<WordList>({
      id: ref.id,
      title: input.title,
      text: input.text,
      scope: input.scope,
      classId: input.scope === "class" ? input.classId : undefined,
      grade: input.scope === "grade" ? input.grade : undefined,
      createdAt: Date.now(),
      createdBy,
    }),
  );
}

export async function listWordLists(): Promise<WordList[]> {
  const snap = await getDocs(wordListsCol());
  return snap.docs
    .map((d) => ({ ...(d.data() as WordList), id: d.id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateWordList(
  id: string,
  input: {
    title: string;
    text: string;
    scope: ContentScope;
    classId?: string;
    grade?: string;
  },
): Promise<void> {
  await setDoc(
    doc(wordListsCol(), id),
    clean({
      title: input.title,
      text: input.text,
      scope: input.scope,
      classId: input.scope === "class" ? input.classId : undefined,
      grade: input.scope === "grade" ? input.grade : undefined,
    }),
    { merge: true },
  );
}

export async function deleteWordList(id: string): Promise<void> {
  await deleteDoc(doc(wordListsCol(), id));
}

export async function getWordList(id: string): Promise<WordList | null> {
  const snap = await getDoc(doc(wordListsCol(), id));
  if (!snap.exists()) return null;
  return { ...(snap.data() as WordList), id: snap.id };
}

export async function getPassage(id: string): Promise<ReadingPassage | null> {
  const snap = await getDoc(doc(passagesCol(), id));
  if (!snap.exists()) return null;
  return { ...(snap.data() as ReadingPassage), id: snap.id };
}

export async function getWordListsForStudent(
  classId: string,
): Promise<WordList[]> {
  const all = await listWordLists();
  return all.filter((wl) => appliesToClass(wl, classId));
}

// ---------------------------------------------------------------------------
// Assignments (admin CRUD + student reads)
// ---------------------------------------------------------------------------

export async function createAssignment(input: {
  title: string;
  scope: AssignmentScope;
  classId?: string;
  grade?: string;
  studentUid?: string;
  contentType: ContentType;
  lessonId?: string;
  wordListId?: string;
  passageId?: string;
  dueAt?: number;
}): Promise<void> {
  const ref = doc(assignmentsCol());
  const createdBy = getAuthenticatedUser()?.uid ?? "";
  await setDoc(
    ref,
    clean<Assignment>({
      id: ref.id,
      title: input.title,
      scope: input.scope,
      classId: input.scope === "class" ? input.classId : undefined,
      grade: input.scope === "grade" ? input.grade : undefined,
      studentUid: input.scope === "student" ? input.studentUid : undefined,
      contentType: input.contentType,
      lessonId: input.contentType === "lesson" ? input.lessonId : undefined,
      wordListId:
        input.contentType === "wordlist" ? input.wordListId : undefined,
      passageId: input.contentType === "passage" ? input.passageId : undefined,
      dueAt: input.dueAt,
      createdAt: Date.now(),
      createdBy,
    }),
  );
}

export async function listAssignments(): Promise<Assignment[]> {
  const snap = await getDocs(assignmentsCol());
  return snap.docs
    .map((d) => ({ ...(d.data() as Assignment), id: d.id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateAssignment(
  id: string,
  input: {
    title: string;
    scope: AssignmentScope;
    classId?: string;
    grade?: string;
    studentUid?: string;
    contentType: ContentType;
    lessonId?: string;
    wordListId?: string;
    passageId?: string;
    dueAt?: number;
  },
): Promise<void> {
  await setDoc(
    doc(assignmentsCol(), id),
    clean({
      title: input.title,
      scope: input.scope,
      classId: input.scope === "class" ? input.classId : undefined,
      grade: input.scope === "grade" ? input.grade : undefined,
      studentUid: input.scope === "student" ? input.studentUid : undefined,
      contentType: input.contentType,
      lessonId: input.contentType === "lesson" ? input.lessonId : undefined,
      wordListId:
        input.contentType === "wordlist" ? input.wordListId : undefined,
      passageId: input.contentType === "passage" ? input.passageId : undefined,
      dueAt: input.dueAt,
    }),
    { merge: true },
  );
}

export async function deleteAssignment(id: string): Promise<void> {
  await deleteDoc(doc(assignmentsCol(), id));
}

export async function getAssignmentsForStudent(
  classId: string,
  uid: string,
): Promise<Assignment[]> {
  const all = await listAssignments();
  return all.filter((a) => appliesToClass(a, classId, uid));
}

// ---------------------------------------------------------------------------
// Reading passages (admin CRUD + student reads)
// ---------------------------------------------------------------------------

export async function createReadingPassage(input: {
  title: string;
  text: string;
  scope: ContentScope;
  classId?: string;
  grade?: string;
}): Promise<void> {
  const ref = doc(passagesCol());
  const createdBy = getAuthenticatedUser()?.uid ?? "";
  await setDoc(
    ref,
    clean<ReadingPassage>({
      id: ref.id,
      title: input.title,
      text: input.text,
      scope: input.scope,
      classId: input.scope === "class" ? input.classId : undefined,
      grade: input.scope === "grade" ? input.grade : undefined,
      createdAt: Date.now(),
      createdBy,
    }),
  );
}

export async function listReadingPassages(): Promise<ReadingPassage[]> {
  const snap = await getDocs(passagesCol());
  return snap.docs
    .map((d) => ({ ...(d.data() as ReadingPassage), id: d.id }))
    .sort((a, b) => a.text.length - b.text.length);
}

export async function updateReadingPassage(
  id: string,
  input: {
    title: string;
    text: string;
    scope: ContentScope;
    classId?: string;
    grade?: string;
  },
): Promise<void> {
  await setDoc(
    doc(passagesCol(), id),
    clean({
      title: input.title,
      text: input.text,
      scope: input.scope,
      classId: input.scope === "class" ? input.classId : undefined,
      grade: input.scope === "grade" ? input.grade : undefined,
    }),
    { merge: true },
  );
}

export async function deleteReadingPassage(id: string): Promise<void> {
  await deleteDoc(doc(passagesCol(), id));
}

export async function getPassagesForStudent(
  classId: string,
): Promise<ReadingPassage[]> {
  const all = await listReadingPassages();
  return all.filter((p) => appliesToClass(p, classId));
}

// ---------------------------------------------------------------------------
// Dashboard aggregation
// ---------------------------------------------------------------------------

type StoredLessonProgress = {
  lessonId?: string;
  completed?: boolean;
  bestWpm?: number;
  bestAcc?: number;
  stars?: number;
  attempts?: number;
  timeSpent?: number;
  lastAt?: number;
};

export type StudentProgressRow = {
  uid: string;
  name: string;
  avatarUrl?: string;
  bestWpm: number;
  bestAcc: number;
  xp: number;
  timeTyping: number;
  completedTests: number;
  lastActive: number;
  lessonsCompleted: number;
  /** total attempts across curriculum lessons */
  lessonAttempts: number;
  /** total seconds spent in curriculum lessons */
  lessonTime: number;
  /** average best accuracy across attempted curriculum lessons (0 if none) */
  lessonAvgAcc: number;
  /** char -> weakness score, from lessons only (see StoredUserDoc.weakKeys) */
  weakKeys: Record<string, number>;
  streakLength: number;
  streakMaxLength: number;
  /** assignmentId -> completed */
  assignmentStatus: Record<string, boolean>;
  /** wordListId -> completed */
  wordListStatus: Record<string, boolean>;
  /** passageId -> completed */
  passageStatus: Record<string, boolean>;
  /** curriculum lessons tried STUCK_ATTEMPTS+ times without passing */
  stuckLessons: { lessonId: string; name: string; attempts: number }[];
  /** curriculum lessons practiced in the last 7 days */
  lessonsThisWeek: number;
  lessonStars: number;
  classId?: string;
  avatar?: EquippedAvatar;
  /** Completed curriculum lessons, used to date certificate levels. */
  lessonMarks: LessonMark[];
};

export const STUCK_ATTEMPTS = 5;

/** One curriculum lesson's progress for a single student (drill-down view). */
export type LessonDetailRow = {
  lessonId: string;
  name: string;
  completed: boolean;
  stars: number;
  bestWpm: number;
  bestAcc: number;
  attempts: number;
  timeSpent: number;
  lastAt: number;
};

/** True when a progress key is a built-in curriculum lesson (not assign/wl/passage/jp). */
function isCurriculumKey(key: string): boolean {
  return (
    !key.startsWith(ASSIGNMENT_PREFIX) &&
    !key.startsWith(WORDLIST_PREFIX) &&
    !key.startsWith(PASSAGE_PREFIX) &&
    !key.startsWith("jp-")
  );
}

async function readLessonProgress(
  uid: string,
): Promise<Map<string, StoredLessonProgress>> {
  const out = new Map<string, StoredLessonProgress>();
  const snap = await getDocs(
    collection(getDb(), "users", uid, "lessonProgress"),
  );
  for (const d of snap.docs) {
    out.set(d.id, d.data() as StoredLessonProgress);
  }
  return out;
}

/**
 * Per-student progress for one class: top-level stats from the user doc plus a
 * read of each student's lessonProgress subcollection (admin-readable). Also
 * resolves which class assignments each student has completed.
 */
export async function getClassProgress(
  classId: string,
): Promise<StudentProgressRow[]> {
  const usersSnap = await getDocs(
    query(collection(getDb(), "users"), where("classId", "==", classId)),
  );
  // teachers aren't part of the class's statistics
  const docs = withoutTeachers(
    usersSnap.docs.map((d) => {
      const data = d.data() as StoredUserDoc;
      return { ...data, uid: data.uid ?? d.id };
    }),
  );

  const allAssignments = await listAssignments();

  const rows = await Promise.all(
    docs.map(async (d) => {
      const progress = await readLessonProgress(d.uid);

      // Filtered per-student (not once for the whole class) so a
      // student-scoped assignment only ever shows up on its target's row.
      const assignments = allAssignments.filter((a) =>
        appliesToClass(a, classId, d.uid),
      );

      let lessonsCompleted = 0;
      let lessonAttempts = 0;
      let lessonTime = 0;
      let accSum = 0;
      let accCount = 0;
      let lessonsThisWeek = 0;
      const stuckLessons: StudentProgressRow["stuckLessons"] = [];
      const lessonMarks: LessonMark[] = [];
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      for (const [key, p] of progress) {
        if (!isCurriculumKey(key)) continue;
        if ((p.lastAt ?? 0) >= weekAgo) lessonsThisWeek++;
        if (p.completed !== true && (p.attempts ?? 0) >= STUCK_ATTEMPTS) {
          stuckLessons.push({
            lessonId: key,
            name: lessonDisplayName(key),
            attempts: p.attempts ?? 0,
          });
        }
        if (p.completed === true) {
          lessonsCompleted++;
          lessonMarks.push({ at: p.lastAt ?? 0, stars: p.stars ?? 0 });
        }
        lessonAttempts += p.attempts ?? 0;
        lessonTime += p.timeSpent ?? 0;
        if ((p.attempts ?? 0) > 0 || p.bestAcc !== undefined) {
          accSum += p.bestAcc ?? 0;
          accCount++;
        }
      }

      const assignmentStatus: Record<string, boolean> = {};
      for (const a of assignments) {
        assignmentStatus[a.id] =
          progress.get(`${ASSIGNMENT_PREFIX}${a.id}`)?.completed === true;
      }

      const wordListStatus: Record<string, boolean> = {};
      const passageStatus: Record<string, boolean> = {};
      for (const [key, p] of progress) {
        if (key.startsWith(WORDLIST_PREFIX)) {
          wordListStatus[key.slice(WORDLIST_PREFIX.length)] =
            p.completed === true;
        } else if (key.startsWith(PASSAGE_PREFIX)) {
          passageStatus[key.slice(PASSAGE_PREFIX.length)] =
            p.completed === true;
        }
      }

      const best = bestWpm(d);
      const row: StudentProgressRow = {
        uid: d.uid,
        name: d.fullName ?? d.name ?? "",
        avatarUrl: d.avatarUrl,
        bestWpm: best?.wpm ?? 0,
        bestAcc: best?.acc ?? 0,
        xp: d.xp ?? 0,
        timeTyping: d.timeTyping ?? 0,
        completedTests: d.completedTests ?? 0,
        // last typing result, or any lesson/game activity (lastActiveAt)
        lastActive: Math.max(
          d.streak?.lastResultTimestamp ?? 0,
          d.lastActiveAt ?? 0,
        ),
        lessonsCompleted,
        lessonAttempts,
        lessonTime,
        lessonAvgAcc: accCount > 0 ? accSum / accCount : 0,
        weakKeys: d.weakKeys ?? {},
        streakLength: d.streak?.length ?? 0,
        streakMaxLength: d.streak?.maxLength ?? 0,
        assignmentStatus,
        wordListStatus,
        passageStatus,
        stuckLessons,
        lessonsThisWeek,
        lessonStars: d.lessonStars ?? 0,
        classId,
        avatar: equippedFromDoc(d as Record<string, unknown>),
        lessonMarks,
      };
      return row;
    }),
  );

  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Per-lesson progress for one student, in curriculum order, for the teacher
 * drill-down. Lessons the student hasn't attempted appear with zeroed stats.
 */
export async function getStudentLessonDetails(
  uid: string,
): Promise<LessonDetailRow[]> {
  const progress = await readLessonProgress(uid);
  return lessonOrder.map((lessonId) => {
    const p = progress.get(lessonId);
    return {
      lessonId,
      name: lessonDisplayName(lessonId),
      completed: p?.completed === true,
      stars: p?.stars ?? 0,
      bestWpm: p?.bestWpm ?? 0,
      bestAcc: p?.bestAcc ?? 0,
      attempts: p?.attempts ?? 0,
      timeSpent: p?.timeSpent ?? 0,
      lastAt: p?.lastAt ?? 0,
    };
  });
}

export type StudentSummary = {
  uid: string;
  name: string;
  classId?: string;
  bestWpm: number;
  bestAcc: number;
  lessonsCompleted: number;
  lessonStars: number;
  avatar?: EquippedAvatar;
  lessonMarks?: LessonMark[];
};

/** Single-student summary used by the certificate page (admin path). */
export async function getStudentSummary(
  uid: string,
): Promise<StudentSummary | null> {
  const userDoc = await getDoc(doc(collection(getDb(), "users"), uid));
  const data = userDoc.exists() ? (userDoc.data() as StoredUserDoc) : undefined;
  if (data === undefined) return null;

  const progress = await readLessonProgress(uid);
  let lessonsCompleted = 0;
  const lessonMarks: LessonMark[] = [];
  for (const [key, p] of progress) {
    if (p.completed !== true) continue;
    if (!isCurriculumKey(key)) continue;
    lessonsCompleted++;
    lessonMarks.push({ at: p.lastAt ?? 0, stars: p.stars ?? 0 });
  }

  const best = bestWpm(data);
  return {
    uid,
    name: data.fullName ?? data.name ?? "",
    classId: data.classId,
    bestWpm: best?.wpm ?? 0,
    bestAcc: best?.acc ?? 0,
    lessonsCompleted,
    lessonStars: data.lessonStars ?? 0,
    avatar: equippedFromDoc(data as Record<string, unknown>),
    lessonMarks,
  };
}
