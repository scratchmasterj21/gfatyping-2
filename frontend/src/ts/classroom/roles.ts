/**
 * Account roles. "teacher" accounts (set by the admin in Classroom ->
 * Students) skip the student rules and are left out of class statistics,
 * leaderboards and reports. Stored as users/{uid}.role; only the admin can
 * write it (an economy field in firestore.rules).
 */
export type Role = "teacher";

export function isTeacherDoc(data: { role?: unknown } | undefined): boolean {
  return data?.role === "teacher";
}

/** Drop teacher accounts from a list of user docs. */
export function withoutTeachers<T extends { role?: unknown }>(docs: T[]): T[] {
  return docs.filter((d) => !isTeacherDoc(d));
}

/**
 * Off the rankings: teachers, and students the admin hid from every
 * leaderboard (users/{uid}.rankHidden, e.g. not using home row fingers).
 * rankHidden is admin-only in firestore.rules; it lasts until undone.
 */
export function isUnrankedDoc(
  data: { role?: unknown; rankHidden?: unknown } | undefined,
): boolean {
  return isTeacherDoc(data) || data?.rankHidden === true;
}

/** Drop teachers and hidden students from a ranking. */
export function withoutUnranked<
  T extends { role?: unknown; rankHidden?: unknown },
>(docs: T[]): T[] {
  return docs.filter((d) => !isUnrankedDoc(d));
}
