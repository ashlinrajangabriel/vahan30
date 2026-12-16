# Gap analysis and redesign

| # | Gap | Effect | Redesign | Priority |
| --- | --- | --- | --- | --- |
| G1 | 30+ apps and subdomains | People cannot tell where to start | One portal, one task-first navigation, one identity | P0 |
| G2 | State/office chosen before intent | Extra steps, wrong-office errors | Ask what the person wants to do; derive office from registration number | P0 |
| G3 | Pop-ups and blanket consent up front | Friction, consent without context | Consent at the point data is collected, per purpose | P1 |
| G4 | Documents and fees found on a separate portal | Rejected and returned applications | Checklist, fee and time limit shown on each service page before starting | P0 |
| G5 | Several status and receipt checkers | Repeat visits and helpdesk calls | One tracking page with a timeline and the current owner role | P0 |
| G6 | No published per-stage time limit | Delays are invisible | Per-stage SLA, visible to citizen and supervisor, with escalation | P0 |
| G7 | Pending bank transactions block new applications | Citizens stuck | Idempotent payments with automatic reconciliation | P0 |
| G8 | Identity check failure dead-ends (for example name spelling mismatch, widely reported in 2026) | Branch visits, stalled transfers | Assisted-verification route with its own SLA; never a dead end | P0 |
| G9 | Desktop-first UI, zoom disabled, separate mobile app | Poor mobile and accessibility experience | Responsive installable web app, no app store needed | P0 |
| G10 | Translation added on top in the browser | Legal terms mistranslated, layout breaks | Reviewed message catalogues per language; machine translation only as a labelled fallback | P1 |
| G11 | Officer work spread over role-specific screens | Slow scrutiny, hard to balance load | Single SLA-ordered work queue per officer | P0 |
| G12 | No closed loop from complaint to performance | Repeat problems | Complaint inquiry, coaching, improvement plan, due-process outcome | P1 |
| G13 | Stateful server sessions | Load concentrates, restarts drop users | Stateless app servers, cache, queue, rate limits | P0 |

## Workflow comparison: transfer of ownership

Today (as published): forms 29 and 30, documents, fee and tax, upload, possible office visit; the applicant has limited sight of where the file is.

Proposed:

1. Seller enters the registration number and verifies.
2. System pre-fills vehicle, tax, insurance, PUC and challan status; blockers are listed immediately.
3. Buyer confirms from their own login.
4. One payment, one receipt.
5. Scrutiny (2 working days), then approval (2 working days).
6. Every step is visible; a breach escalates to the supervisor automatically.

The time limits above are proposed targets. Statutory limits are set by each state.

## Ask only for what government systems do not hold

The registration record already identifies the vehicle and owner. Each request is
checked against the register first; the applicant supplies only the remainder.

| Request | Applicant supplies | Confirmed online by | Visit |
|---|---|---|---|
| Duplicate certificate, lost or stolen | Police report number | Lender, if any | None |
| Duplicate certificate, damaged | Photo; old card posted back | Lender, if any | None |
| Change of address | Proof, only if Aadhaar lacks it | Lender, if any | None |
| Transfer on sale | Buyer's mobile number | Buyer; lender, if any | None |
| Name or father's name correction | Nothing if Aadhaar is correct; otherwise name and proof | None | None |
| Loan added or removed | Nothing | Lender | None |
| Renewal of registration | Nothing | None | Vehicle inspection |

Battery-electric vehicles need no PUC certificate. Fitness certificates apply to
transport vehicles, electric ones included; private vehicles hold none.

To confirm with the department before real use (secondary sources only):

- Whether a state requires a stamp-paper affidavit for a duplicate. Rule 53
  names a police report and Form 26.
- The current notification listing Aadhaar-based faceless services. Aadhaar is
  voluntary, so an office route must remain for people without it.
- The PUC exemption wording under rule 115 and fitness rules under rule 62.
- The form and documents for name correction.

## Escalation of late files

Citizens today can complain but cannot push a late file up the chain. Here the
applicant escalates once the due date passes; the file goes to the office head,
then the Transport Commissioner, then the grievance and vigilance cell, 2 working
days per level, until staff act. This mirrors the first and second appeal in the
state Right to Public Services Acts. See the escalation rules in the [PRD](03-prd.md).

## Audit of this prototype

### Closed

- A returned file needs a reply from the applicant, and the timeline shows each step.
- Officers see files waiting on applicants.
- The registering authority can record a system outage, which excuses that stage.
- Complaints can be raised before any officer has acted; findings are recorded and shown to the applicant.
- Officers can see their own figures and file a written reply.
- A vacancy can be filled.
- Officers review each file on one page, verify each supplied item and return only what needs correcting.
- Officers take files by name, so the escalation and the applicant see who has it; the office head can free a file.
- Applicants can withdraw an undecided file.
- Each persona sees only its own menu and services.
- New, temporary and other-state registration, and licence services, run through the same rules.

### Still open

- No document upload; payments and receipts are simulated, with no gateway.
- Ownership is matched against a synthetic register; identity (Aadhaar) is not integrated.
- No notifications; alert preferences are saved but nothing is sent.
- Improvement plan check-ins at 30, 60 and 90 days are not recorded.
- The appeal is decided by the same role that issued the order; a separate appellate authority is needed.
- Escalation is not yet counted in performance figures or linked to Right to Public Services penalties.
- Approval updates the owner and lender on the sample register; no certificate is issued.
- Police, insurer, PUC, lender and Aadhaar links are simulated; document upload takes a reference only.
- Transfer by succession or auction is not covered.
- Licence register is a sample; test slots and licence card printing are not modelled.
