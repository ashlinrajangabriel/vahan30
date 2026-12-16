import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "./lib/i18n/index.ts";
import { TokenBucket } from "./lib/security/rate-limit.ts";
import { demoMode, readSession, SESSION_COOKIE } from "./lib/security/session.ts";

const num = (v: string | undefined, fallback: number) => (Number(v) > 0 ? Number(v) : fallback);
const perClient = new TokenBucket(num(process.env.RATE_LIMIT_PER_MINUTE, 120), 60_000);
const writes = new TokenBucket(20, 60_000);
const everyone = new TokenBucket(num(process.env.RATE_LIMIT_GLOBAL_PER_SECOND, 300), 1_000);

const busy = (status: 429 | 503, retryAfter: number) =>
  new NextResponse("Too many requests. Please try again shortly.", {
    status,
    headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" },
  });

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Load shedding applies to everyone, including demo users.
  const ceiling = everyone.take("all");
  if (!ceiling.ok) return busy(503, ceiling.retryAfter);

  const exempt =
    demoMode() &&
    process.env.DEMO_RATE_LIMIT_EXEMPT !== "false" &&
    readSession(request.cookies.get(SESSION_COOKIE)?.value) !== null;

  // Client addresses are only trustworthy behind our own reverse proxy.
  const ip = process.env.TRUST_PROXY === "true" ? request.headers.get("x-real-ip") : null;
  if (!exempt && ip) {
    const bucket = request.method === "GET" || request.method === "HEAD" ? perClient : writes;
    const result = bucket.take(ip);
    if (!result.ok) return busy(429, result.retryAfter);
  }

  if (pathname.startsWith("/api/")) return NextResponse.next();

  const first = pathname.split("/")[1] ?? "";
  if (!isLocale(first)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${DEFAULT_LOCALE}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self'${dev ? " 'unsafe-inline'" : ""}`,
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("x-locale", first);
  headers.set("content-security-policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/|sw\\.js|manifest\\.webmanifest|icon\\.svg|offline\\.html).*)"],
};
