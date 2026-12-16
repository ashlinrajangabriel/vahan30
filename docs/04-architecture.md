# Architecture

## Stack decision

| Criterion | Next.js (TypeScript, Node) | PHP (Laravel) |
| --- | --- | --- |
| One language across UI and server | Yes | No |
| Mobile-first, installable web app | Built in with little work | Needs a separate front-end build |
| Server rendering for slow devices | Yes | Yes |
| Hosting familiarity in government | Good | Very good |

**Choice: Next.js with TypeScript, PostgreSQL, Redis.** It gives server-rendered pages that work with little JavaScript, shared types between screens and rules, and one codebase for citizen, officer and admin. Laravel is a sound alternative; the domain rules and database schema here port directly.

## Shape

A modular monolith first. Split services only where load proves it.

```
CDN / WAF
  -> reverse proxy (TLS, limits, timeouts)
      -> Next.js app (stateless, N copies)
          -> PostgreSQL (primary + replica), partitioned by state
          -> Redis (sessions, rate limits, cache)
          -> job queue (notifications, reconciliation, SLA escalation)
          -> object storage (documents, scanned)
  -> adapters: identity, payment, insurance, PUC, challan, existing registration data
```

## Code layout

```
src/app            routes and screens
src/lib/domain     business rules (no framework code)
src/lib/data       storage (in memory, optionally saved to Redis for the hosted demo; replace with a PostgreSQL adapter)
src/lib/security   sessions, rate limiting
src/lib/i18n       languages and message catalogues
src/proxy.ts       request guard: limits, security headers, locale
```

## Keeping the server up

- Stateless app; scale horizontally.
- Limits at three layers: edge, reverse proxy, application.
- Global request ceiling sheds load with `503` and `Retry-After` before the process is overwhelmed.
- Small request bodies, upstream timeouts, connection caps.
- Reference data is static and cacheable.
- Slow or external work belongs in a queue, never in the request.
- Payments and submissions are idempotent so retries are safe.
- Health endpoint at `/api/v1/health`.

The rate limiter is per process. The demo store can be kept in Redis (`src/lib/data/persist.ts`): each change is written as a new numbered copy with "set if not exists", so concurrent servers cannot overwrite each other and the loser retries on the newer data. That suits a demo; production uses PostgreSQL with row-level transactions and shared rate-limit storage.

Load testing has not been done. Capacity must be proven against the peak figures in the site survey before launch.
