import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "demo_session";
export const SESSION_SECONDS = 2 * 60 * 60;

// The proxy and the app may be separate module instances, so the fallback
// development secret is shared through the process environment.
function secret(): string {
  const configured = process.env.SESSION_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET (32+ characters) is required");
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  return process.env.SESSION_SECRET;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function issueSession(userId: string, now = Date.now()): string {
  const payload = `${userId}.${now + SESSION_SECONDS * 1000}`;
  return `${payload}.${sign(payload)}`;
}

/** When a valid token was issued, so older sessions can be revoked. */
export function issuedAt(token: string | undefined): number | null {
  const expires = Number(token?.split(".")[1]);
  return Number.isFinite(expires) ? expires - SESSION_SECONDS * 1000 : null;
}

export function readSession(token: string | undefined, now = Date.now()): string | null {
  if (!token) return null;
  const [userId, expires, mac, extra] = token.split(".");
  if (!userId || !expires || !mac || extra !== undefined) return null;
  const expected = Buffer.from(sign(`${userId}.${expires}`));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Number(expires) > now ? userId : null;
}

export const demoMode = () => process.env.DEMO_MODE === "true";
