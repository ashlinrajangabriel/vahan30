# vahan30

A pro bono proposal and working prototype for a simpler, faster citizen vehicle-services portal and RTO back office.

> **Unofficial prototype.** Not affiliated with, endorsed by, or operated by the Ministry of Road Transport and Highways, NIC or any State Transport Department. No real citizen, vehicle, officer or payment data is used. All people, applications and complaints in the demo are synthetic. The State Emblem and official logos are deliberately not used.

## What is here

| Path | Contents |
| --- | --- |
| `docs/` | Design documents, listed below |
| `data/reference/` | Public reference data: states, offices, languages, services |
| `src/` | Next.js app (citizen portal, officer workbench, administration, leaders' 360° view) |
| `db/schema.sql` | PostgreSQL schema for the production data layer |
| `deploy/` | Reverse-proxy configuration |
| `tests/` | Domain and security tests |

## Documents

- [Product requirements (PRD)](docs/03-prd.md): personas, decisions, acceptance criteria and open gaps
- [Site survey](docs/01-site-survey.md) and [gap analysis](docs/02-gap-analysis.md) of the current portals
- [Architecture](docs/04-architecture.md), [URL map](docs/05-url-map.md), [SLA and performance policy](docs/06-sla-and-performance.md), [security](docs/07-security.md)

## Run it

Requires Node.js 24 or newer.

```bash
npm ci
npm run demo      # development server with demo users, http://localhost:3000
npm test
npm run typecheck
npm run build
```

Use the demo user list in the header to switch between roles.

### Keeping demo data (optional)

By default the demo data lives in memory and resets when the server restarts. To keep it, and to share it between several server copies (as on serverless hosting), set a Redis REST endpoint, such as Upstash:

```bash
KV_REST_API_URL=...      # or UPSTASH_REDIS_REST_URL
KV_REST_API_TOKEN=...    # or UPSTASH_REDIS_REST_TOKEN
```

Each change is saved as a new numbered copy of the demo store, so two servers saving at once never overwrite each other; the later one reloads and applies its change again. Uploaded files are stored apart from the store for 30 days. This is for the demo only; production uses PostgreSQL and object storage.

### Hosting the demo

Any Node.js 24 host works, including Vercel's free tier deployed from the command line (`npx vercel`). Set `DEMO_MODE=true`, `TRUST_PROXY=true`, a `SESSION_SECRET` you generate yourself (`openssl rand -hex 32`), and the two Redis variables above. Keep secrets in the host's settings, never in the repository.

## Status

Prototype. Before any production use it needs: a PostgreSQL adapter for `src/lib/data/store.ts`, real identity (OTP, Aadhaar/DigiLocker, staff SSO with MFA), payment gateway integration, document storage with malware scanning, shared rate-limit storage, an accessibility audit (GIGW 3.0 / WCAG 2.1 AA), STQC certification and an independent security audit.
