# Product requirements

## Goal

Let a citizen finish a vehicle service on a phone without an office visit wherever the law allows, and let each office see and meet its time limits.

## For policy makers: one page

**What changes for the citizen**

1. **Ask only for what the government does not hold.** Each request is checked against the vehicle register first. Insurance, PUC, fitness, tax and loan status are read, not uploaded. Typical requests need nothing, or one reference number.
2. **Confirmations happen online.** Lenders and buyers confirm on their own screen. No signed Form 29/30/35 or paper NOC to carry.
3. **Aadhaar replaces documents where it already holds the fact.** Name, father's or spouse's name (from the Aadhaar "care of" field) and address are matched by e-KYC with consent. Aadhaar stays voluntary; a document route remains for everyone else.
4. **The citizen sees who has the file and when it is due.** Each stage shows the desk, the due date and an estimated decision date.
5. **Late files can be escalated by the citizen.** The file goes to the office head, then the Transport Commissioner, then the grievance and vigilance cell, every 2 working days, until staff act on it. Every action taken is shown to the citizen.

**What changes for the department**

1. Time limits per stage, measured in working days, excused during recorded outages.
2. Officer performance from facts (late stages, confirmed complaints), with a due-process path to improvement plans, separation and rehiring.
3. One rule set per service, in code, that states and auditors can read.

**Decisions needed from the department**

| # | Decision | Why it matters |
| --- | --- | --- |
| D1 | Accept Aadhaar e-KYC as proof for name, father's name and address corrections | Removes the document step for most corrections |
| D2 | Drop the stamp-paper affidavit for duplicate certificates where states still ask for it | Rule 53 names only a police report and Form 26 |
| D3 | Adopt the escalation ladder and the 2-working-day time per level; link it to the state Right to Public Services Act appeals and penalties | Gives the escalation legal force |
| D4 | Treat lender and buyer online confirmation as equal to signed forms | Removes office visits for transfers and loans |
| D5 | Publish per-stage time limits and the holiday calendar for each state | The clock depends on both |
| D6 | Accept OCI register and visa/FRRO records, checked online with the Ministry of Home Affairs, as identity proof | Lets foreign residents and OCI holders apply online like citizens |
| D7 | Each state to publish its rule on self-drive rental for foreign visitors | Feeds the state setting behind the rental check |
| D8 | Serve vehicle and licence services from one portal, with one sign-in, one tracker and one escalation ladder; keep the licence register behind an interface and retire the separate licence front end in stages | Citizens see one government service, not two systems |
| D9 | Register fully built new vehicles at the dealer without an inspection visit, with invoice and insurance sent electronically | Removes the most common visit for new vehicles |
| D10 | Publish, per state, which services unpaid challans and toll dues block, and show all dues on one page with online payment | Owners learn of a block before they apply, not at the counter |
| D11 | Forest departments and districts issue route passes from the vehicle register, with published hours and exemptions per route | One pass system instead of a different checkpost practice per route |

## Roles

| Role | Main jobs |
| --- | --- |
| Citizen / vehicle owner | Apply, track, respond to returns, escalate late files, complain |
| Dealer | New and temporary registration for buyers; own vehicles' services |
| Buyer | Confirm a purchase online |
| Foreign visitor (no sign-in) | Check licence validity and rental vehicles |
| Foreign resident / OCI cardholder | Same services as a citizen, verified from Home Affairs records |
| Lender (financier) | Confirm loan position online |
| Forest checkpost officer | Check passes, record entry and exit, see overstays |
| Platform administrator (two) | Propose and approve configuration changes |
| Leader (elected or senior oversight) | 360° view of backlogs, time limits, complaints and bottlenecks for their region; attention notes to office heads |
| Scrutiny clerk | Check documents, forward or return |
| Motor vehicle inspector | Inspect where required |
| Approving officer (ARTO) | Approve or reject |
| Registering authority (RTO) | Office queue, first escalation level, outages, staffing |
| Vigilance officer | Inquire into complaints; third escalation level |
| HR officer | Performance cases and vacancies |
| State administrator (Transport Commissioner) | Second escalation level, configuration, final orders |


## One portal for vehicles and licences

Today vehicle services (Vahan) and licence services (Sarathi) are separate systems with separate front ends, logins, trackers and grievance routes, although they share citizens, offices, staff, payments and identity checks.

**Recommendation: bring licence services into this portal, and keep the licence register as a separate system behind an interface for now.**

| Option | For | Against |
| --- | --- | --- |
| Keep both portals as they are | Nothing to change | Citizens learn two systems; address and identity entered twice; two grievance routes |
| One portal, two registers (recommended) | One sign-in, tracker, escalation, staff queue and rules engine; registers stay with their owners and migrate later | Needs an interface to the licence register |
| Merge the registers now | Single source of truth | Highest risk; long migration; not needed to give citizens one service |

Shared in the prototype: identity and Aadhaar rules, address rules, time limits, escalation, staff review, menus and the tracker. Separate: the licence register itself ([licence rules](../src/lib/domain/licence.ts#L{L_lic})).

## What each person sees

Menus show only what that person needs ([menus](../src/app/[locale]/layout.tsx)); the services list shows only what they can apply for.

| Person | Menu | Lands on |
| --- | --- | --- |
| Visitor, not signed in | Home, Services, Track, Travel passes, Offices, International | Home |
| Citizen | Services, Licence, My applications, Dues, Travel passes, Confirmations, Profile | My applications |
| OCI cardholder or foreign resident | As citizen, plus International | My applications |
| Dealer | Dealer desk (new and temporary registration), Services, My applications, Dues, Confirmations, Profile | Dealer desk |
| Lender | Confirmations | Confirmations |
| Forest checkpost officer | Checkpost | Checkpost |
| Platform administrator | Platform, Home | Platform, Home |
| Clerk, inspector, approver | Work queue, My record | Work queue |
| Office head (RTO) | Office queue, Administration | Office queue |
| Vigilance, HR, Transport Commissioner | Administration | Administration |

- AC-NAV-1. Applicants see only services open to their role; staff and lenders see no applicant menus. *B*
- AC-NAV-2. A dealer cannot apply for licence services and a citizen cannot apply for dealer services. *T*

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
- P New registration at the dealer, temporary registration
- P Registration of a vehicle from another state (after its NOC)
- N Reassignment of registration mark
- N Fitness certificate and duplicate, with appointment
- N Conversion and alteration
- N Registration cancellation, surrender, release
- N Vehicle particulars
- N Road tax and balance fee payment
- L Diplomatic vehicle registration
- L Trade certificate

### Licence services (brought in from the separate licence system)
- P Learner's licence, with online rules test for Aadhaar holders
- P Driving licence test, or training centre certificate in its place
- P Licence renewal, duplicate licence, change of address
- P International Driving Permit
- N Additional vehicle class, licence endorsement for transport vehicles
- L Driving school and test track onboarding

### Permits
- L New permit, renewal, surrender, temporary permit, national permit, all-India tourist permit, checkpost tax

### Numbers and payments
- N Payment status, receipt verification, automatic reconciliation
- L Choice number booking and auction

### Industry and ecosystem
- L Dealer onboarding, homologation, CNG, speed limiter and location tracker makers, PUC centres, fitness stations, scrapping, recalls

### Officer workbench
- P SLA-ordered queue; one review page per file with applicant, subject, checks, history and escalation
- P Take a file, verify each supplied item, return only the items to correct, forward, approve, reject
- P Maker-checker (one person cannot both scrutinise and approve a file)
- N Bulk actions, inspection capture on mobile, work redistribution

### Administration
- P SLA monitoring and performance signals
- P Complaint inquiry
- P Improvement plan, due process, offboarding, vacancy creation
- P Platform configuration with two-person approval: time limits, reporting lines, designations, regions, offices, office holders; archive and restore, never delete
- N Holiday calendar, state-wise fees configuration
- P Reporting lines, memos, suspension, decisions and appeals
- P Office reports with CSV export
- N Audit search


## Rules that apply to every service

Each rule has acceptance criteria (AC). "Verified by" says how this prototype checks it: **T** automated test, **B** run by hand in the browser against a production build.

### Register first ([requirements](../src/lib/domain/requirements.ts#L152))

- AC-R1. Given a vehicle in the applicant's name, when they open a service, then every fact the register holds is shown as "On record" or "Not needed" and is not asked for. *T, B*
- AC-R2. Given an expired insurance, PUC, fitness or tax, then the request cannot be submitted and the page says what to fix. *T, B*
- AC-R3. Battery-electric vehicles are never asked for PUC; private vehicles are never asked for fitness. *T, B*
- AC-R4. A vehicle not registered to the applicant is refused. *T*
- AC-R5. Before applying, the page states whether an office visit is needed. *B*

### Online confirmations ([respondConsent](../src/lib/domain/workflow.ts#L22))

- AC-C1. Given a recorded loan, the lender's confirmation is requested automatically; given none, it is "Not needed". *T, B*
- AC-C2. Staff cannot act until every confirmation is given; the stage clock starts after the last one. *T*
- AC-C3. A refusal closes the request with the reason shown. *T*
- AC-C4. The person confirming sees who asked, the vehicle and what was verified. *B*

### Time limits and timeline ([timeline](../src/lib/domain/workflow.ts#L193), [sla](../src/lib/domain/sla.ts))

- AC-S1. Time limits count working days, skipping Sundays and listed holidays. *T*
- AC-S2. The applicant sees each stage as done, current (with due date) or upcoming (with estimate). *T, B*
- AC-S3. Estimates never fall in the past; once a stage is late, they count from today. *T, B*
- AC-S4. A stage affected by a recorded outage is excused from performance figures. *T*

### Escalation ([escalation](../src/lib/domain/escalation.ts))

- AC-E1. The escalate button appears only to the applicant, only after the current stage's due date, and only while the file is with the office. *T, B*
- AC-E2. Escalation goes first to the office head; if the file has not moved, it climbs every 2 working days to the Transport Commissioner and then the grievance and vigilance cell. *T, B*
- AC-E3. Only the current level holder (of that office, for the office head) can record action; the note is shown to the applicant. *T, B*
- AC-E4. Recording action does not stop the climb; only moving the file (clear, return or reject) closes the escalation. *T*
- AC-E5. One open escalation per file; escalated files are listed on the workbench and in administration. *B*

### Officer workflow ([transition](../src/lib/domain/workflow.ts#L82))

- AC-W1. Only the role of the current stage, in the file's office, can act; an officer who acted in another role on the file cannot act again (maker-checker). *T*
- AC-W2. Return and reject need a reason; a resubmission needs a note saying what changed. *T*
- AC-W3. Two people acting on the same file at once cannot both succeed (version check). *T*
- AC-W4. Approval updates the register, so the next request starts from the new facts. *T, B*
- AC-REV-1. The clerk must mark every item the applicant supplied as correct before forwarding; items on record need no re-check. *T, B* ([transition](../src/lib/domain/workflow.ts#L82))
- AC-REV-2. A return names the items to correct; the applicant must give a new value for each, and only those lose their verified mark. *T*
- AC-REV-3. An officer can take a file, so the applicant and supervisors see who has it; a taken file is worked only by that officer, and the office head can free it. *T, B* ([claim](../src/lib/domain/workflow.ts#L48))
- AC-REV-4. The inspector must record the inspection result to pass a file. *T*
- AC-W5. The applicant can withdraw any file not yet decided; open escalations close with it. *T* ([withdraw](../src/lib/domain/workflow.ts#L61))

### Documents ([documents](../src/lib/domain/documents.ts))

Proof of address, proof of name, photo of a damaged certificate, police report copy and passport page are uploaded as files; other items stay typed values (new address, buyer's mobile, certificate numbers that other systems issue).

- AC-DOC-1. A document item needs an uploaded file before the request can be made. The type is read from the file's content (PDF, JPEG or PNG only), up to 2 MB; the name is cleaned and a SHA-256 hash is kept. *T, B*
- AC-DOC-2. Only the applicant and officers at the file's office can open a document; anyone else gets "not found". Every opening is recorded with who and when. The file is served with a sandboxing policy so it cannot run anything. *T, B*
- AC-DOC-3. An officer cannot mark a document correct without having opened that version; the review page shows an image preview, an Open button, who opened it and earlier versions. *T, B*
- AC-DOC-4. When a document is sent back, the applicant uploads a new file against that item only; the earlier version is kept, and the officer must open the new one. *T, B*
- **Gaps:** files are kept in memory, or in Redis for 30 days when the demo is hosted; production needs object storage with encryption, malware scanning before an officer can open a file, and retention rules; DigiLocker documents could replace many uploads.

### Reporting lines and discipline ([discipline](../src/lib/domain/discipline.ts))

Each officer has a post and reports to one officer: Assistant and Motor Vehicle Inspector to the ARTO, the ARTO to the RTO, the RTO, HR and vigilance to the Transport Commissioner. The staff page shows the organisation, each officer's standing, memos and suspensions. Rules follow the usual pattern of state discipline and appeal rules; periods and penalty names are samples.

- AC-ORG-1. Each officer's chain runs up to the state; supervisors see their own line and team, the office head, HR, vigilance and the state see the whole organisation. *T, B*
- AC-DIS-1. A minor memo comes from anyone above the officer in the chain (or vigilance); a major charge memo only from the office head, vigilance or the state. *T, B*
- AC-DIS-2. The officer replies in writing within 15 days (HR records "no reply" after that). The office head decides minor charges for office staff, with only minor penalties: warning, censure, increment withheld. *T*
- AC-DIS-3. Suspension is only pending a major charge, by the office head for their own staff or by the state; it releases the officer's files, stops them working on files, and lapses unless reviewed every 90 days. *T, B*
- AC-DIS-4. A major charge is inquired into by HR, never by the issuer, and decided by the state, never by the issuer. *T*
- AC-DIS-5. Removal or dismissal takes effect only after the 30-day appeal period: access ends, held files return to the queue, reports move to the officer's own supervisor, and a vacancy opens with the same post and line. An appeal goes to the authority above the one who decided. *T*
- **Gaps:** subsistence allowance and pay effects are not modelled; inquiry hearings, witnesses and documents are a single note; state cadre posts and authorities need each state's rules.

### Platform administration ([platform](../src/lib/domain/platform.ts))

Two platform administrators keep the platform's configuration: time limits per stage, reporting lines, designations, regions (state, district, city, town, village), registered offices, and the "who is responsible" list on the home page. Reporting lines and designations are changed by dragging a person onto a manager or a designation (or tapping one, then the other; plain selects work without JavaScript).

- AC-PLAT-1. Only platform administrators propose changes; a change takes effect only when the other administrator approves it; nobody approves their own; a rejection needs a reason; only one change per record can wait at a time. *T, B*
- AC-PLAT-2. Reporting lines are frozen: applicant escalations, attention notes and discipline climb them, so they change only through a release, and the console shows them read-only. Designations come from a list that is itself changed by proposal. *T, B*
- AC-PLAT-3. Approval is refused if the record changed after the proposal was made; the proposer can withdraw. *T*
- AC-PLAT-4. Nothing is deleted. A region with active regions or offices under it cannot be archived; office codes are never reused, an archived office is restored instead. *T*
- AC-PLAT-5. Archiving an office with open files or staff needs a successor office; open files, staff and dealers move to it, and new applications go there. The archive record keeps the office as it was, the files, staff and dealers moved, the count of decided files kept under the old code, the reason, the proposer and the approver. Restoring keeps the record. *T, B*
- AC-PLAT-6. "Who is responsible" entries (Union, State, District, Local body) start with name, designation and email not set; administrators fill them only with an https link to an official page, and the date it was checked is shown. Entries are archived with their region. The home page shows the entries for the chosen area and every level above it. *T, B*
- **Gaps:** time-limit changes apply to stages already running; production needs versioned configuration with an effective date. Configuration lives in the demo store (memory, or Redis when hosted); production keeps it in the database with the same approval records. Names and contacts of office holders are left empty on purpose until filled from official sources.

### Leaders: 360° view and attention notes ([insights](../src/lib/domain/insights.ts), [attention](../src/lib/domain/attention.ts))

A leader (for example a minister's office or a district's elected representative) needs to see where service is failing and to ask for it to be fixed, without touching files or leaning on individual staff. The 360° view gives the picture; attention notes give the lever, through the existing chain of command.

The view is a set of linked charts over one selection. Selecting a place drills down state → district → city or town → office → desk and officer; selecting a department (vehicle and RC, loan and NOC, new registration, licence) or a desk (clerk, inspection, approval) filters every chart; a period of 30, 90 or 365 days applies throughout. It shows open and late files, decisions and on-time rate, complaints (tickets), applicant escalations and outages (incidents), weekly intake against decisions, the backlog with a four-week forecast, and officers ranked by late files held. Every chart has a table view and a tooltip on hover; the selection is kept in the address so a view can be shared.

The pressure follows the DoPT instructions on official dealings with MPs and MLAs: acknowledge within 15 days, reply within 15 days of the acknowledgement.

- AC-LEAD-1. Leaders, the Transport Commissioner and vigilance see the 360° view for their region (the demo leader: the state); an office head sees their own office only; other roles get "not found". *T, B*
- AC-LEAD-2. The view carries file numbers, office, service, desk and dates, never applicants' names, vehicles or documents. Leaders cannot open individual files, act on them, assign them or discipline anyone. *T, B*
- AC-LEAD-3. Drill-down figures add up at each level; levels with a single child are skipped; the breadcrumb returns to any level above. *T, B*
- AC-LEAD-4. An officer is flagged as a bottleneck when holding three or more late files, or when their late rate is at least 20 points above the median of the officers shown (and 30% or more, over at least five stages). *T, B*
- AC-LEAD-5. The forecast is a straight line from the last eight weeks of intake and decisions, with a band from the typical week-to-week variation (median absolute deviation), so one-off batches do not distort it; it says how many weeks the backlog takes to clear when decisions outpace intake. It is labelled a guide, not a promise. *T, B*
- AC-LEAD-6. An attention note goes to the office head, or to the Transport Commissioner for a region or an office without a head, never to a clerk or inspector. It lists the late files in scope at the time of writing; one open note per scope; the addressee acknowledges within 15 days and sends an action taken report (at least what was done and by when) within 15 days of acknowledging. If overdue or unsatisfactory, the leader escalates it once up the reporting line with fresh time limits; at the head of the department the next step is the review meeting. The leader closes it. Every step is recorded and visible to vigilance. *T, B*
- AC-LEAD-7. Files on an open note show "on attention note" and come first in the office queue; the office head sees a banner until the note is answered. *T, B*
- **Gaps:** the sample offices outside TN01 are synthetic, generated the same way on every server; a real deployment reads the same figures from the database. Leaders' scope by constituency needs a mapping of offices to constituencies. Interim replies and transfers of wrongly addressed notes (5 working days in the DoPT instructions) are not modelled.

### Reports ([reports](../src/lib/domain/reports.ts))

- AC-REP-1. Supervisors, HR, vigilance and the state see, for 30, 90 or 365 days: per service received, approved, rejected, open, with applicant, on time against charter days (time with the applicant not counted) and average days; per officer stages, late, returned, rejected, held and confirmed complaints; open files by age; collections. Office staff see their office, the state sees all. *B*
- AC-REP-2. Each report downloads as CSV; cells that a spreadsheet would run as a formula are made plain text; other roles get "not found". *T, B*

### Complaints and performance ([performance](../src/lib/domain/performance.ts))

- AC-P1. A complaint counts against an officer only after vigilance confirms it with a recorded finding. *T*
- AC-P2. A review is possible only when the published threshold is met; separation needs plan, reply, hearing, order and a completed appeal period. *T*
- AC-P3. Offboarding opens a vacancy for the same role and office; HR records the hire. *B*

## Workflows

Each workflow lists today's process (from the live portal and state guidance), the proposed process, acceptance criteria, code and remaining gaps.

### Duplicate registration certificate (Form 26, rule 53)

- **Today:** Form 26, police report, insurance, PUC, address proof, tax receipt, financier NOC on paper; some states also ask for a stamp-paper affidavit; office visit common.
- **Proposed:** pick vehicle and reason. Lost or stolen: police report number only. Damaged or faded: photo, old card posted back. Lender confirms online if a loan exists. Everything else from the register.
- **Code:** [rules](../src/lib/domain/requirements.ts#L193), [submit](../src/lib/data/store.ts#L528).
- AC-DUP-1. Lost asks for a lost-document report number; stolen asks for an FIR number; damaged or faded asks for neither. *T, B*
- AC-DUP-2. No affidavit is asked for (pending D2). *B*
- **Gaps:** police report number is not checked with the police system; the old certificate is not marked as replaced.

### Change of address (Form 33, rule 59)

- **Today:** Form 33, address proof, RC, insurance, PUC, financier NOC; listed among the Aadhaar-authenticated faceless services.
- **Proposed:** if Aadhaar shows the new address, it is fetched with consent; otherwise type it and give a proof number. Lender confirms online if a loan exists.
- **Code:** [rules](../src/lib/domain/requirements.ts#L203), [register update](../src/lib/data/store.ts#L651).
- AC-ADR-1. With Aadhaar, nothing is typed or uploaded; the address to be printed is shown before submitting. *T, B*
- AC-ADR-2. If the certificate already shows the Aadhaar address, the request is stopped as unnecessary. *T*
- AC-ADR-3. On approval the register address changes. *T*
- **Gaps:** moving to another state needs the NOC and re-registration flow.

### Name correction (owner's or father's/spouse's name)

- **Today:** state procedure, usually an application with an affidavit and identity documents, decided at the office.
- **Proposed:** choose which name. If Aadhaar is already correct, the name (or the care-of name, with "S/O" removed) is matched by e-KYC and no document is needed. If Aadhaar has no care-of entry, or the applicant prefers, type it and give a proof number.
- **Code:** [rules](../src/lib/domain/requirements.ts#L214), [register update](../src/lib/data/store.ts#L652).
- AC-NAM-1. With Aadhaar, the old and new names are both shown before submitting. *T, B*
- AC-NAM-2. If the certificate already matches Aadhaar, the request is stopped. *T, B*
- AC-NAM-3. On approval the register name changes. *T, B*
- **Gaps:** pending D1; the central form for this service needs confirming.

### Transfer of ownership on sale (Forms 29 and 30)

- **Today:** seller and buyer sign Forms 29 and 30 (Aadhaar OTP signing exists in some states), plus insurance, PUC, address proof, PAN or Form 60, financier NOC.
- **Proposed:** seller enters the buyer's registered mobile number; the buyer and, if any, the lender confirm online; the register changes owner on approval.
- **Code:** [rules](../src/lib/domain/requirements.ts#L233), [buyer lookup](../src/lib/data/store.ts#L528), [owner update](../src/lib/data/store.ts#L648).
- AC-TRF-1. An unknown mobile number, or the seller's own, is refused. *T*
- AC-TRF-2. The buyer sees the seller, vehicle and verified facts before confirming. *B*
- AC-TRF-3. On approval the buyer owns the vehicle. *T*
- **Gaps:** succession and auction transfers; pending traffic challans are not checked; insurance is not moved to the buyer; the buyer's tax-residence rules for another state.

### Add or remove hypothecation (Forms 34 and 35, rules 60 and 61)

- **Today:** forms signed by owner and financier, plus NOC for removal, submitted at the office.
- **Proposed:** the lender confirms online; adding is stopped if a loan is already recorded, removing if none is.
- **Code:** [rules](../src/lib/domain/requirements.ts#L183), [register update](../src/lib/data/store.ts#L649).
- AC-HYP-1. Add without a lender confirmation never reaches staff. *T*
- AC-HYP-2. On approval the register loan entry is added or cleared. *T*
- **Gaps:** the lender is fixed in the demo; a real flow needs the lender chosen from a registered list.

### Renewal of registration (Form 25, rule 52)

- **Today:** Form 25, insurance, PUC, tax receipt and a vehicle inspection.
- **Proposed:** documents from the register; one inspection visit, stated up front.
- **Code:** [rules](../src/lib/domain/requirements.ts#L238), [register update](../src/lib/data/store.ts#L657).
- AC-REN-1. The page says one visit is needed. *T, B*
- AC-REN-2. Transport vehicles are directed to fitness renewal instead. *T*
- AC-REN-3. On approval registration is extended by five years. *T*
- **Gaps:** inspection booking.

### No objection certificate (Form 28, rule 54)

- **Today:** Form 28, RC, insurance, tax and PUC; police clearance in some states.
- **Proposed:** facts from the register; lender confirms online if a loan exists.
- **Code:** [rules](../src/lib/domain/requirements.ts#L117).
- **Gaps:** pending challans and police clearance are not checked; the receiving state's flow is not modelled.

### New vehicle registration at the dealer (Forms 20-22, section 39-41, rule 47)

- **Today:** dealer uploads invoice, insurance, Form 21 and 22, buyer's ID and address proof; inspection in some states.
- **Proposed:** vehicle details from the maker's type-approval data; invoice and insurance arrive electronically; buyer confirms online with their verified address; no inspection for fully built vehicles; a body built after sale is inspected once.
- **Code:** [rules](../src/lib/domain/registration.ts#L42), [subjects](../src/lib/data/store.ts#L488), [number assignment](../src/lib/data/store.ts#L595).
- AC-NEW-1. No invoice or no valid insurance stops the request. *T*
- AC-NEW-2. Approval creates the vehicle on the register in the buyer's name, with a new number, and removes it from the dealer's stock. *T, B*
- AC-NEW-3. Temporary registration is valid one month (six months for body building) and cannot be issued twice. *T*
- **Gaps:** fancy and choice numbers, high-security plate tracking, tax calculation and payment.

### Vehicle from another state (Form 27, section 47)

- **Today:** NOC on paper from the old state, re-registration with documents and inspection within 12 months of moving.
- **Proposed:** the NOC is read from the national register; insurance and PUC from records; address from Aadhaar or proof; one chassis and engine check.
- **Code:** [rules](../src/lib/domain/registration.ts#L71).
- AC-RR-1. Without an NOC issued to this state the request is stopped. *T, B*
- AC-RR-2. Approval gives the vehicle a local number in the owner's name. *T*
- AC-RR-3. Approving an NOC here records the destination state on the vehicle, and a second NOC is refused. *T*
- **Gaps:** road tax refund from the old state; the 12-month limit is shown, not enforced.

### Licence services

- **Today:** a separate portal, login and tracker; documents uploaded again for each request.
- **Proposed:** the same portal and rules engine read the licence register; identity and address come from Aadhaar or Home Affairs records.
- **Code:** [rules](../src/lib/domain/licence.ts#L27).
- AC-DL-1. The driving test opens 30 days after the learner's licence and closes when it expires. *T*
- AC-DL-2. Aadhaar holders take the rules test online; others visit once. *T, B*
- AC-DL-3. A medical certificate is asked only from age 40. *T*
- AC-DL-4. A training centre certificate replaces the driving test. *T, B*
- AC-DL-5. Renewal opens a year before expiry; more than a year after expiry, a test is needed again. *T, B*
- AC-DL-6. International Driving Permit needs a valid Indian licence and is valid one year, or until the licence expires if sooner. *T*
- **Gaps:** age is asked, not read; additional classes and transport endorsements; test slot booking.

## Tax, challans and toll dues

- **Today:** road tax is paid in the vehicle system; challans in the separate e-challan system; toll dues on highway systems. Reports say unpaid challans and tolls now block transfer, NOC, fitness and permits; the notification was not found, so this is a state setting to be confirmed.
- **Proposed:** one Dues page per owner showing tax, challans and tolls, with online payment and receipts; requests check dues from the same records and stop with the amount and a pointer to pay.
- **Code:** [dues rules](../src/lib/domain/dues.ts), [settings](../data/reference/dues-policy.json), [page](../src/app/[locale]/dues/page.tsx).
- AC-DUE-1. Unpaid challans stop transfer, NOC and renewal (as set per state); paying them clears the block. *T, B*
- AC-DUE-2. Challans sent to court cannot be paid online and show as "with court". *T, B*
- AC-DUE-3. Only the owner can pay; a quarterly tax payment moves the tax date on by three months, counted from today if lapsed, and issues a receipt. *T, B*
- AC-DUE-4. Unpaid tolls stop transfer and NOC until paid. *T*
- AC-DUE-5. Late quarterly tax adds a penalty for each month or part late, capped at the tax, and the receipt shows it. *T*
- AC-DUE-6. An owner can contest an unpaid challan with grounds; it goes to the virtual court, cannot then be paid online, and still blocks the services it blocked. *T, B*
- **Gaps:** payment is simulated (no gateway); tax and penalty rates are samples, not a state schedule; lifetime tax at registration is not computed; the court's decision is not fed back.

## Forest and hill route passes

These are not RTO permits. Forest departments and district administrations run them; the vehicle register supplies insurance, PUC and fitness.

| Route | Rule (to confirm) |
| --- | --- |
| Athirappilly – Malakkappara – Valparai (SH 21) | Day only; 45 km forest stretch crossed within two hours; no stopping, plastic or liquor; Tamil Nadu e-pass at Malakkappara and Aliyar |
| Nilgiris | E-pass under a Madras High Court order; district vehicles (TN43) and public transport exempt; seasonal daily caps |
| Kodaikanal | E-pass; residents and public transport exempt; seasonal caps |
| Bandipur – Mudumalai | Closed to traffic at night; no pass in the day |

- **Code:** [pass rules](../src/lib/domain/passes.ts), [routes](../data/reference/travel-routes.json), [page](../src/app/[locale]/passes/page.tsx).
- AC-PASS-1. Entry must leave enough time to exit before the route closes. *T, B*
- AC-PASS-2. Insurance, PUC and fitness must be valid on the travel date. *T*
- AC-PASS-3. Exempt registrations and routes with no pass say so instead of issuing one. *T, B*
- AC-PASS-4. Anyone can check; a pass is issued only for the person's own vehicle or a licensed rental, once per route per day. *T, B*
- AC-PASS-5. The state administrator sets each route's daily limit, separately for weekdays and weekends, with a reason; every change is logged; the office head can see the limits but not change them. *T, B*
- AC-PASS-6. Drivers see how many passes are left for their date; when a day is full no pass is issued; a blank limit means none. *T, B*
- AC-PASS-7. Routes with entry slots (two hours on the forest route) can be limited per slot; the residents' reserve needs resident areas and cannot exceed the day's limit. *T, B*
- AC-PASS-8. Visitors can use only the day's limit less the residents' reserve; residents can use the whole day; drivers are told which limit stopped them. *T, B*
- AC-CHK-1. Only checkpost staff record entry and exit, on the pass's own date, entry before exit. *T, B*
- AC-CHK-2. A vehicle still inside, or out, after the time allowed is flagged as overstayed; the checkpost sees counts for today. *T, B*
- AC-CHK-3. No entry is recorded once there is not enough time to get through before the route closes. *T*
- **Gaps:** resident areas are set by registration prefix (samples TN41, KL64), not by address; checkpost staff are not tied to one checkpost; no alert is sent on an overstay; residents' exemption by address; each route's rules are from news and travel sources.

## Foreign nationals and OCI cardholders

The same principle applies: use records the government already holds. For people without Aadhaar those are the OCI register and the visa and FRRO records of the Ministry of Home Affairs. Public page: `/{lang}/foreigners`.

| Person | Drives with | Identity used | Typical need |
| --- | --- | --- | --- |
| Visitor, under a year | Foreign licence plus IDP, for one year from arrival; the IDP is issued abroad | Passport and visa | Rent a car or scooter safely |
| Foreign resident on a visa | IDP for a year, then an Indian licence | Passport, visa, FRRO registration; Aadhaar optional after 182 days, lapses with the visa | Own and register vehicles |
| OCI cardholder | IDP for a year, then an Indian licence | OCI card; no FRRO registration; Aadhaar optional, valid 10 years | Own and register vehicles like a citizen |

Code: [identity rules](../src/lib/domain/requirements.ts#L124), [applicant facts](../src/lib/data/store.ts#L476), [licence check](../src/lib/domain/visitor.ts#L19), [rental check](../src/lib/domain/visitor.ts#L35), [state settings](../data/reference/foreigner-policy.json).

- AC-INT-1. People without Aadhaar are never shown an Aadhaar question; the document route is used. *T, B*
- AC-INT-2. OCI and foreign-resident identity is shown as verified from the Ministry of Home Affairs record. *T, B*
- AC-INT-3. A foreign resident whose visa or FRRO registration has expired cannot submit any request until it is renewed. *T*
- AC-INT-4. Address proof for a foreign resident accepts the e-FRRO registration number. *T, B*
- AC-INT-5. "Can I drive here?" accepts a foreign licence with IDP for one year from arrival, refuses a foreign licence alone, and points residents to an Indian licence after the year. *T, B*
- AC-INT-6. "Check a rental vehicle" works without signing in and shows the rental licence, insurance, fitness and PUC; it shows the operator's business name and no private owner's details. *T, B*
- AC-INT-7. An unlicensed private vehicle, lapsed insurance, or an unknown number gives "Do not rent". *T, B*
- AC-INT-8. Each state has a setting for self-drive rental by foreign visitors: allowed, not allowed (gives "Do not rent") or to be confirmed (gives "Check before renting"). *T, B*
- AC-INT-9. A foreign resident whose visa has expired cannot be named as a buyer. *T*
- **Gaps:** rental agreements and deposits are private contracts and stay outside the register; only Tamil Nadu has a state setting, taken from the 2020 central advisory and still to be confirmed.

## End-to-end check

| Flow | How it was checked |
| --- | --- |
| Duplicate, lost, with loan: apply, lender confirms, clerk sees verified checklist | Browser |
| Name correction by Aadhaar: apply, clerk, ARTO, register shows new name | Browser and test |
| Sale: seller gives buyer mobile, buyer confirms with details shown | Browser and test |
| Foreign resident: change of address without Aadhaar, identity from FRRO record | Browser and test |
| Visitor: licence check and rental check, including a state without a confirmed rule | Browser and test |
| Late file: applicant escalates, office head records action, Transport Commissioner sees it at the next level | Browser and test |
| Change of address without Aadhaar: apply, return one item, resubmit, verify, approve | Test |
| New registration: dealer applies, buyer confirms, clerk takes and verifies, ARTO approves, buyer's profile shows the new number | Browser and test |
| Other-state vehicle, learner's licence, test, renewal, permit: right checks per persona | Browser and test |
| Menus for each persona | Browser |
| Dues: pay quarterly tax and a toll; challans stop a dealer's transfer | Browser and test |
| Pass: too-late entry refused; rental pass issued to a foreign resident; Tamil page on a phone | Browser and test |
| Pass limit: administrator sets 1 per day with a reason; first driver gets it; second is told the day is full | Browser and test |
| Slot and reserve: administrator sets 2 a day, 1 per slot, 1 for residents; first visitor gets a pass, second is told visitor passes are used up | Browser and test |
| Checkpost: officer looks up a pass, records entry; closed hours refuse entry; overstay flagged | Browser and test |
| Contest: dealer contests a challan with grounds; it shows as with the court | Browser and test |
| Documents: a fake PDF is refused; a PNG bill is uploaded and the request made; another citizen cannot open it; the clerk sees the preview, returns it, the applicant uploads a clearer PDF, the clerk is stopped until opening it, then forwards | Browser and test |
| Discipline: RTO issues a major charge memo to the inspector and suspends them; the organisation chart shows the suspension and open memo | Browser and test |
| Reports: RTO sees 90-day figures and downloads officer CSV; a clerk gets "not found" | Browser and test |
| Platform: admin A drags the inspector onto the RTO, admin B approves; archiving TN01 without a successor is refused; with TN2, admin A approves and the archive record lists files, staff and dealers moved; Tamil home page on a phone shows "not set" entries for Valparai and every level above | Browser and test |
| Leader: lands on the 360° view; drills Tamil Nadu → Madurai → TN64 → the ARTO, whose late files are listed by number; hovers for details; sends a note on Chennai, which goes to the Transport Commissioner, who acknowledges it with the report due in 15 days; the office head sees only their office; a clerk gets "not found"; the platform console shows reporting lines frozen; the view fits a phone | Browser and test |
| Return, resubmit, complaint, outage, performance case, offboarding, rehire | Browser and test (earlier rounds) |

Run the tests with `npm test`; see [domain tests](../tests/domain.test.ts).

## Not built yet

Real payment gateway (payments and receipts are simulated); document storage outside memory, with malware scanning; certificate and licence card issue and dispatch; SMS and email sending; test slot booking; linking escalation to performance figures and Right to Public Services penalties; Hindi and Tamil text for service questions and checklist lines (page text is translated).

## Non-functional

- Mobile first, installable, usable on slow networks
- GIGW 3.0 / WCAG 2.1 AA
- Digital Personal Data Protection Act, 2023: purpose limitation, minimal data, deletion schedule
- Rate limits and load shedding; no single point of failure in production
- Every state change audited

## Out of scope for the prototype

Real identity verification (Aadhaar is simulated), payments, document upload, integration with any government system.

## Open questions for the department

1. Which services may be approved without an office visit in each state?
2. Which statutory time limits apply per state, and what is the holiday calendar?
3. Who is the appointing and appellate authority for each staff category?
4. Can the department expose APIs to existing registration data, or is migration expected?
5. Which officer holds each escalation level in each state, and should the time per level differ?
6. Do states accept Aadhaar care-of as proof of father's name when it is present?
7. Can the licence register expose an interface to this portal, so the separate licence front end can be retired in stages?
8. Which states still inspect fully built new vehicles at registration, and can they adopt dealer-point registration?
9. Which services do unpaid challans and toll dues block in each state, and under which notification?
10. Will forest departments and districts issue route passes from a shared system, and who publishes each route's hours and exemptions?
