# Product requirements

## Goal

Let a citizen finish a vehicle service on a phone without a branch visit wherever the law allows, and let each office see and meet its time limits.

## Success measures

| Measure | Target |
| --- | --- |
| Start to submission, simple service | under 5 minutes |
| Stages completed within SLA | at least 95% |
| Applications returned for missing documents | down 50% from baseline |
| Page weight, first visit | under 200 KB compressed |
| Availability | 99.9% monthly |

## Roles

| Role | Main jobs |
| --- | --- |
| Citizen / vehicle owner | Apply, pay, track, respond to returns, complain |
| Dealer | New and temporary registration, hypothecation |
| Scrutiny clerk | Check documents, forward or return |
| Motor vehicle inspector | Inspect where required |
| Approving officer (ARTO) | Approve or reject |
| Registering authority (RTO) | Office queue, escalations, staffing |
| Vigilance officer | Inquire into complaints |
| HR officer | Performance cases and vacancies |
| State administrator (appointing authority) | Configuration, final orders |

## Function inventory

Legend: **P** in this prototype, **N** next, **L** later.

### Public information
- P Service catalogue with documents, forms, fees, time limits
- P Office directory by state
- P Language selection
- N Rules, circulars, downloadable forms, FAQ
- L Public dashboard with open data

### Vehicle services
- P Change of address
- P Transfer of ownership (sale, succession, auction)
- P Duplicate registration certificate
- P Hypothecation addition
- P Hypothecation termination
- P Name correction on the registration certificate
- P Renewal of registration
- P No objection certificate
- N Temporary and permanent registration
- N Reassignment of registration mark
- N Fitness certificate and duplicate, with appointment
- N Conversion and alteration
- N Registration cancellation, surrender, release
- N Vehicle particulars
- N Road tax and balance fee payment
- L Diplomatic vehicle registration
- L Trade certificate

### Permits
- L New permit, renewal, surrender, temporary permit, national permit, all-India tourist permit, checkpost tax

### Numbers and payments
- N Payment status, receipt verification, automatic reconciliation
- L Choice number booking and auction

### Industry and ecosystem
- L Dealer onboarding, homologation, CNG, speed limiter and location tracker makers, PUC centres, fitness stations, scrapping, recalls

### Officer workbench
- P SLA-ordered queue, forward, approve, return, reject with reason
- P Maker-checker (one person cannot both scrutinise and approve a file)
- N Bulk actions, inspection capture on mobile, work redistribution

### Administration
- P SLA monitoring and performance signals
- P Complaint inquiry
- P Improvement plan, due process, offboarding, vacancy creation
- N Holiday calendar, state-wise rules and fees configuration
- N Audit search and export

## Non-functional

- Mobile first, installable, usable on slow networks
- GIGW 3.0 / WCAG 2.1 AA
- Digital Personal Data Protection Act, 2023: purpose limitation, minimal data, deletion schedule
- Rate limits and load shedding; no single point of failure in production
- Every state change audited

## Out of scope for the prototype

Real identity verification, payments, document upload, integration with any government system.

## Open questions for the department

1. Which services may be approved without an office visit in each state?
2. Which statutory time limits apply per state, and what is the holiday calendar?
3. Who is the appointing and appellate authority for each staff category?
4. Can the department expose APIs to existing registration data, or is migration expected?
