import { cookies } from "next/headers";
import { loadStore } from "./data/persist.ts";
import { findUser } from "./data/store.ts";
import { demoMode, issuedAt, readSession, SESSION_COOKIE, SESSION_SECONDS } from "./security/session.ts";
import type { User } from "./domain/types.ts";

export async function currentUser(): Promise<User | undefined> {
  if (!demoMode()) return undefined;
  await loadStore();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = findUser(readSession(token));
  // Sessions issued before "sign out everywhere" are refused.
  if (user?.profile && (issuedAt(token) ?? 0) <= user.profile.sessionsValidAfter) return undefined;
  return user;
}

/** Expiry of the current session, for display. */
export async function sessionExpiry(): Promise<Date | null> {
  const at = issuedAt((await cookies()).get(SESSION_COOKIE)?.value);
  return at === null ? null : new Date(at + SESSION_SECONDS * 1000);
}
