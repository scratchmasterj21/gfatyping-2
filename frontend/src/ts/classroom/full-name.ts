import type { User } from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";

import { getDb } from "../firebase";

const KEY = "gfa-full-name-synced:";

/** The student's full name from their Google account, if any. */
export function googleFullName(user: User): string | undefined {
  const name = user.providerData
    .find((p) => p.providerId === "google.com")
    ?.displayName?.trim();
  return name !== undefined && name !== "" ? name.slice(0, 60) : undefined;
}

/**
 * Usernames are cut to 16 characters ("JacquelineKuroiwa" -> "JacquelineKuroiw"),
 * so keep the full Google name on users/{uid}.fullName for reports and the
 * class dashboard. One write per device, only when it changed.
 */
export async function syncFullName(user: User): Promise<void> {
  const name = googleFullName(user);
  if (name === undefined) return;
  const key = KEY + user.uid;
  if (localStorage.getItem(key) === name) return;
  await updateDoc(doc(getDb(), "users", user.uid), { fullName: name });
  localStorage.setItem(key, name);
}
