# Security and privacy

## In the prototype

- Strict security headers and a per-request script nonce
- Signed, HTTP-only, same-site session cookie
- Demo sign-in works only when `DEMO_MODE=true`; there are no passwords
- Role and office checks on the server for every action
- Maker-checker and version checks on workflow changes
- Per-client and global rate limits. With `DEMO_RATE_LIMIT_EXEMPT=true`, signed demo users skip the per-client limit; the global ceiling still applies
- No secrets in the repository; see `.env.example`
- Uploads: one file per request on a separate path with its own 3 MB proxy limit; same-origin check; type read from the file's content (PDF, JPEG, PNG), 2 MB cap, cleaned names, SHA-256 hash; files served only to the applicant and officers at the file's office, with a sandboxing content policy, `nosniff` and no caching; every opening recorded
- CSV exports quote every cell and neutralise spreadsheet formulas
- Leaders' 360° view is built from an anonymised dataset (file numbers, office, service, desk, dates); leaders cannot open files, documents or applicants' details, and every attention note is recorded and visible to vigilance
- Charts are drawn as SVG without inline styles or third-party scripts, so the strict content security policy holds

## Required before production

- Real identity with MFA for staff
- Secrets manager and key rotation
- Redis-backed limits, web application firewall, DDoS protection
- Append-only audit log stored apart from the application
- Encryption of personal data at rest, field-level for identity numbers
- Never store Aadhaar numbers; use tokenised references from the identity provider
- Authorisation on every record read, especially vehicle owner details
- Object storage for documents with encryption, malware scanning before officers can open a file, and retention rules
- Dependency and container scanning, independent penetration test (CERT-In empanelled)

To report a problem in this prototype, open an issue without personal data. Do not report vulnerabilities of government systems here; send them to CERT-In.
