import { cookies } from "next/headers";
import { findUser } from "./data/store.ts";
import { demoMode, readSession, SESSION_COOKIE } from "./security/session.ts";
import type { User } from "./domain/types.ts";

export async function currentUser(): Promise<User | undefined> {
  if (!demoMode()) return undefined;
  return findUser(readSession((await cookies()).get(SESSION_COOKIE)?.value));
}
