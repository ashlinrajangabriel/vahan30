# vahan30

A pro bono proposal and working prototype for a simpler, faster citizen vehicle-services portal and RTO back office.

> **Unofficial prototype.** Not affiliated with, endorsed by, or operated by the Ministry of Road Transport and Highways, NIC or any State Transport Department. No real citizen, vehicle, officer or payment data is used. All people, applications and complaints in the demo are synthetic. The State Emblem and official logos are deliberately not used.

## What is here

| Path | Contents |
| --- | --- |
| `docs/` | Design documents, listed below |
| `data/reference/` | Public reference data: states, offices, languages, services |
| `src/` | Next.js app (citizen portal, officer workbench, administration) |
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

## Status

Prototype. Before any production use it needs: a PostgreSQL adapter for `src/lib/data/store.ts`, real identity (OTP, Aadhaar/DigiLocker, staff SSO with MFA), payment gateway integration, document storage with malware scanning, shared rate-limit storage, an accessibility audit (GIGW 3.0 / WCAG 2.1 AA), STQC certification and an independent security audit.
