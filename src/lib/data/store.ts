/**
 * Demo data store. Everything here is synthetic. It is held in memory, and saved to Redis
 * when configured (see persist.ts). Replace with a PostgreSQL adapter (see db/schema.sql).
 */
import { duesChecks, nextQuarter, taxStatus, type Challan, type Receipt, type TollDue } from "../domain/dues.ts";
import { createHash, randomUUID } from "node:crypto";
import { checkFile, isFileItem, safeName, sizeText, type StoredDocument } from "../domain/documents.ts";
import { licenceChecks, type LicenceRecord } from "../domain/licence.ts";
import { availability, canEnterNow, capFor, isResident, passCheck, ROUTES, routeById, type CapChange, type DailyCap, type TravelPass } from "../domain/passes.ts";
import { newVehicleChecks, reRegistrationChecks, type NewVehicle, type OtherStateVehicle } from "../domain/registration.ts";
import { serviceBySlug, serviceName, SERVICES } from "../domain/reference.ts";
import { cleanAnswers, requirements, type AadhaarRecord, type Applicant, type Check, type VehicleRecord } from "../domain/requirements.ts";
import type { PerformanceCase } from "../domain/performance.ts";
import { canParent, cleanText, isPlatformAdmin, normalise, REPORTING_LINES_FROZEN, STAFF_ROLES, targetOf, type ArchiveRecord, type Change, type Leader, type Office, type Proposal, type Region } from "../domain/platform.ts";
import { advanceDiscipline, issueMemo, teamOf, onDuty, PENALTY_LABEL, reviewSuspension, SEPARATING, separationDue, suspend,
  type DisciplineCase, type DisciplineEvent, type Severity } from "../domain/discipline.ts";
import { addresseeFor, canSeeInsights, isLeader, noteStep, raiseNote, underAttention, type AttentionNote, type NoteEvent } from "../domain/attention.ts";
import { levelOf, openEscalation } from "../domain/escalation.ts";
import { DAY, type Dataset, type Fact, type Node } from "../domain/insights.ts";
import { slaState } from "../domain/sla.ts";
import { RuleError, type Application, type Complaint, type Profile, type Role, type Service, type User } from "../domain/types.ts";

export const DEMO_OFFICE = "TN01";

export interface Vacancy {
  id: string; role: Role; office: string | null; openedAt: string; caseId: string;
  /** The post and reporting line the new hire takes over. */
  post?: string; reportsTo?: string | null;
  filledBy: string | null;
}

export interface Store {
  users: User[];
  /** Synthetic stand-in for Aadhaar e-KYC, by user id. */
  aadhaar: Record<string, AadhaarRecord>;
  /** New vehicles in dealers' stock, from makers' type-approval data. */
  stock: NewVehicle[];
  /** Vehicles registered in other states, from the national register. */
  otherState: OtherStateVehicle[];
  /** From the e-challan system. */
  challans: Challan[];
  /** Unpaid tolls reported by highway operators. */
  tolls: TollDue[];
  receipts: Receipt[];
  passes: TravelPass[];
  /** Uploaded documents. Production keeps them in object storage after a malware scan; here they are in memory. */
  documents: StoredDocument[];
  /** Daily pass limits per route, set by the state administrator. */
  passCaps: Record<string, DailyCap>;
  capLog: CapChange[];
  /** Serial for numbers this office assigns. */
  serial: number;
  /** Synthetic stand-in for the driving licence register. */
  licences: LicenceRecord[];
  /** Synthetic stand-in for the national vehicle register. */
  vehicles: VehicleRecord[];
  applications: Application[];
  complaints: Complaint[];
  cases: PerformanceCase[];
  /** Memos, charges, decisions and appeals. */
  discipline: DisciplineCase[];
  /** Platform configuration, changed only through approved proposals. */
  regions: Region[];
  offices: Office[];
  leaders: Leader[];
  designations: string[];
  proposals: Proposal[];
  /** Approved time-limit changes, by service: working days per stage. */
  sla: Record<string, number[]>;
  vacancies: Vacancy[];
  /** Leaders' attention notes and the replies to them. */
  attention: AttentionNote[];
}

const user = (id: string, name: string, role: Role, office: string | null = DEMO_OFFICE): User =>
  ({ id, name, role, office, active: true });

const contact = (mobile: string, mail: string, address: string, over: Partial<Profile> = {}): Profile => ({
  mobile: mobile.replace(/\s/g, ""), email: `${mail}@demo.invalid`, address,
  alerts: { sms: true, email: false }, sessionsValidAfter: 0,
  identity: "aadhaar", visaUntil: null, nationality: null, ...over,
});

/** Regions, offices and empty "who is responsible" entries for the demo state. Office codes are from the national dashboard. */
function platformSeed(now: Date, posts: string[]) {
  const region = (id: string, name: string, kind: Region["kind"], parentId: string | null): Region => ({ id, name, kind, parentId, status: "active", archived: null });
  const regions = [
    region("tn", "Tamil Nadu", "state", null),
    region("chennai", "Chennai", "district", "tn"), region("coimbatore", "Coimbatore", "district", "tn"), region("madurai", "Madurai", "district", "tn"),
    region("chennai-city", "Chennai", "city", "chennai"), region("coimbatore-city", "Coimbatore", "city", "coimbatore"),
    region("madurai-city", "Madurai", "city", "madurai"), region("pollachi", "Pollachi", "town", "coimbatore"),
    region("valparai", "Valparai", "town", "coimbatore"), region("aliyar", "Aliyar", "village", "pollachi"),
  ];
  const at = now.toISOString();
  const office = (code: string, name: string, regionId: string): Office => ({ code, name, regionId, registeredAt: at, status: "active", archived: null });
  const offices = [
    office(DEMO_OFFICE, "Chennai (Central)", "chennai-city"), office("TN2", "Chennai (North West)", "chennai-city"),
    office("TN66", "Coimbatore (Central)", "coimbatore-city"), office("TN41", "Pollachi", "pollachi"),
    office("TN633", "Valparai (unit office)", "valparai"), office("TN64", "Madurai (Central)", "madurai-city"),
  ];
  // Entries start empty: names, designations and contacts are filled in by administrators from official sources.
  let n = 0;
  const slot = (level: Leader["level"], regionId: string | null): Leader => ({
    id: `L${++n}`, level, regionId, name: null, designation: null, email: null, source: null, checkedOn: null, status: "active", archived: null,
  });
  const leaders = [
    slot("union", null), slot("union", null), slot("state", "tn"), slot("state", "tn"),
    ...regions.filter((r) => r.kind === "district").map((r) => slot("district", r.id)),
    ...regions.filter((r) => ["city", "town", "village"].includes(r.kind)).map((r) => slot("local", r.id)),
  ];
  return { regions, offices, leaders, designations: [...new Set(posts)], proposals: [] as Proposal[], sla: {} as Record<string, number[]> };
}

export function seed(now = new Date()): Store {
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const users = [
    { ...user("citizen1", "Demo Citizen", "citizen", null), profile: contact("90000 00001", "citizen1", "12 Sample Street, Chennai 600001") },
    { ...user("citizen2", "Demo Buyer", "citizen", null), profile: contact("90000 00002", "buyer", "34 Example Road, Chennai 600002") },
    user("financier1", "Demo Bank (lender)", "financier", null),
    { ...user("oci1", "Demo OCI Holder", "citizen", null), profile: contact("90000 00004", "oci", "7 Harbour View, Chennai 600004", { identity: "oci", nationality: "Sample country A" }) },
    { ...user("foreign1", "Demo Foreign Resident", "citizen", null), profile: contact("90000 00005", "resident", "9 Tech Park Road, Chennai 600005",
      { identity: "foreign_resident", nationality: "Sample country B", visaUntil: ago(-240) }) },
    { ...user("dealer1", "Demo Dealer", "dealer"), profile: contact("90000 00003", "dealer", "56 Showroom Lane, Chennai 600003") },
    user("clerk1", "Demo Clerk A", "clerk"),
    user("clerk2", "Demo Clerk B", "clerk"),
    user("clerk3", "Demo Clerk C", "clerk"),
    user("inspector1", "Demo Inspector", "inspector"),
    user("approver1", "Demo ARTO", "approver"),
    user("rto1", "Demo RTO", "rto"),
    user("vigilance1", "Demo Vigilance Officer", "vigilance", null),
    user("hr1", "Demo HR Officer", "hr", null),
    user("admin1", "Demo State Administrator", "state_admin", null),
    // Forest checkpost staff work for the forest department, not the RTO.
    user("checkpost1", "Demo Forest Checkpost", "checkpost", null),
    // Two platform administrators: every configuration change needs both.
    user("platform1", "Demo Platform Admin A", "platform_admin", null),
    user("platform2", "Demo Platform Admin B", "platform_admin", null),
    // Oversees the whole state's figures and can ask office heads for attention; cannot act on files.
    { ...user("leader1", "Demo Leader (state)", "leader", null), scope: "tn" },
  ];
  // Posts and reporting lines. Post names are samples; each state's cadre rules differ.
  const LINES: Record<string, [string, string | null]> = {
    clerk1: ["Assistant, licensing and registration", "approver1"],
    clerk2: ["Assistant, licensing and registration", "approver1"],
    clerk3: ["Assistant, licensing and registration", "approver1"],
    inspector1: ["Motor Vehicle Inspector", "approver1"],
    approver1: ["Assistant Regional Transport Officer", "rto1"],
    rto1: ["Regional Transport Officer, office head", "admin1"],
    hr1: ["Establishment (HR) section", "admin1"],
    vigilance1: ["Vigilance officer", "admin1"],
    admin1: ["Transport Commissioner (state)", null],
    checkpost1: ["Forest guard (forest department)", null],
  };
  for (const u of users as User[]) if (LINES[u.id]) { u.post = LINES[u.id]![0]; u.reportsTo = LINES[u.id]![1]; u.suspension = null; }
  const sample = sampleOffices(now);

  const app = (n: number, service: string, over: Partial<Application> = {}): Application => ({
    no: `DEMO-${String(n).padStart(6, "0")}`,
    service,
    applicantId: "citizen1",
    vehicle: `TN01ZZ${String(1000 + n)}`,
    office: DEMO_OFFICE,
    status: "in_progress",
    stageIndex: 0,
    assigneeId: null,
    stageStartedAt: ago(1),
    submittedAt: ago(1),
    note: null,
    outage: null,
    history: [],
    checks: [],
    request: {},
    escalations: [],
    returnItems: [],
    verified: {},
    consents: [],
    version: 1,
    ...over,
  });

  const closed = (from: number, count: number, actorId: string, breaches: number) =>
    Array.from({ length: count }, (_, i) =>
      app(from + i, "duplicate-rc", {
        // Filler history belongs to nobody, except the one file behind the sample complaint.
        applicantId: from === 200 && i === 0 ? "citizen1" : "archive",
        // Spread over the last four weeks so the timeline is not one spike.
        status: "approved", submittedAt: ago(8 + ((i * 7 + from) % 21)), stageStartedAt: ago(8 + ((i * 7 + from) % 21)),
        history: [{ role: "clerk", action: "forward", actorId, startedAt: ago(8 + ((i * 7 + from) % 21)),
          endedAt: ago(8 + ((i * 7 + from) % 21) - (i < breaches ? 4 : 1 + (i % 2))), breached: i < breaches, excused: false }],
      }),
    );

  const vehicle = (regNo: string, description: string, over: Partial<VehicleRecord> = {}): VehicleRecord => ({
    regNo, description, ownerId: "citizen1", ownerName: "Demo Citizen", fatherName: "Demo Parent",
    address: "12 Sample Street, Chennai 600001", use: "private", fuel: "petrol",
    registrationUntil: ago(-400), insuranceUntil: ago(-200), pucUntil: ago(-90), fitnessUntil: null,
    taxUntil: ago(-400), financierId: null, rentalLicence: null, ...over,
  });

  return {
    users: [...users, ...sample.users],
    aadhaar: {
      citizen1: { name: "Demo Citizen", careOf: "S/O Demo Parent Senior", address: "12 Sample Street, Chennai 600001" },
      citizen2: { name: "Demo Buyer", careOf: null, address: "34 Example Road, Chennai 600002" },
      dealer1: { name: "Demo Dealer", careOf: null, address: "56 Showroom Lane, Chennai 600003" },
      // OCI holders resident for 182 days may hold Aadhaar (valid 10 years); this one does.
      oci1: { name: "Demo OCI Holder", careOf: null, address: "7 Harbour View, Chennai 600004" },
    },
    stock: [
      { chassis: "MA1SAMPLE0000001", engine: "ENG0001", model: "Sample hatchback, petrol", use: "private", fuel: "petrol", dealerId: "dealer1",
        invoiceNo: "INV-2026-0451", insuranceUntil: ago(-365), bodyBuilt: true, tempRegNo: null, tempUntil: null },
      { chassis: "MA1SAMPLE0000002", engine: "ENG0002", model: "Sample electric scooter", use: "private", fuel: "electric", dealerId: "dealer1",
        invoiceNo: "INV-2026-0452", insuranceUntil: ago(-365), bodyBuilt: true, tempRegNo: null, tempUntil: null },
      // Not yet sold, so registration is refused until the invoice exists.
      { chassis: "MA1SAMPLE0000003", engine: "ENG0003", model: "Sample goods carrier chassis", use: "transport", fuel: "diesel", dealerId: "dealer1",
        invoiceNo: null, insuranceUntil: null, bodyBuilt: false, tempRegNo: null, tempUntil: null },
    ],
    otherState: [
      { regNo: "KA01MN5555", ownerId: "citizen1", model: "Sample sedan, diesel", use: "private", fuel: "diesel", insuranceUntil: ago(-200),
        pucUntil: ago(-90), financierId: null, noc: { to: "TN", issuedAt: ago(12) } },
      // Moved here, but the home state has not issued an NOC yet.
      { regNo: "MH12PQ8888", ownerId: "oci1", model: "Sample SUV, petrol", use: "private", fuel: "petrol", insuranceUntil: ago(-120),
        pucUntil: ago(-60), financierId: null, noc: null },
    ],
    serial: 100,
    challans: [
      { no: "TN-CH-0001", regNo: "TN01DL7777", offence: "Speeding (sample)", amount: 1000, issuedAt: ago(40), status: "pending" },
      { no: "TN-CH-0002", regNo: "TN01DL7777", offence: "No seat belt (sample)", amount: 1000, issuedAt: ago(25), status: "pending" },
      { no: "TN-CH-0003", regNo: "TN01CD4321", offence: "Riding without helmet (sample)", amount: 1000, issuedAt: ago(120), status: "court" },
    ],
    tolls: [{ id: "TOLL-0001", regNo: "TN01TR5678", plaza: "Sample toll plaza, NH 44", amount: 345, since: ago(30), paid: false }],
    receipts: [],
    passes: [],
    documents: [],
    passCaps: Object.fromEntries(ROUTES.map((r) => [r.id, { ...r.dailyCap }])),
    capLog: [],
    licences: [
      { no: "TN0120150001234", holderId: "citizen1", kind: "driving", classes: ["LMV", "MCWG"], issuedAt: ago(4000), validUntil: ago(-2000),
        address: "12 Sample Street, Chennai 600001", idpUntil: null },
      // Held for 40 days, so the driving test can be booked.
      { no: "TN01L20260000777", holderId: "citizen2", kind: "learner", classes: ["LMV"], issuedAt: ago(40), validUntil: ago(-140),
        address: "34 Example Road, Chennai 600002", idpUntil: null },
      // Expires in three weeks, so renewal can be tried.
      { no: "TN0120060009876", holderId: "oci1", kind: "driving", classes: ["LMV"], issuedAt: ago(7300), validUntil: ago(-21),
        address: "7 Harbour View, Chennai 600004", idpUntil: null },
    ],
    vehicles: [
      // The certificate misspells the owner's name and has an old address, so corrections can be tried.
      vehicle("TN01AB1234", "Petrol car with a bank loan", { financierId: "financier1", ownerName: "Demo Citisen", address: "8 Old Street, Chennai 600005" }),
      vehicle("TN01EV2025", "Electric scooter", { fuel: "electric", pucUntil: null }),
      // Quarterly tax falls due in ten days, so it can be paid in the demo.
      vehicle("TN01TR5678", "Diesel goods vehicle", { use: "transport", fuel: "diesel", fitnessUntil: ago(-300), taxUntil: ago(-10) }),
      vehicle("TN01CD4321", "Petrol motorcycle, PUC expired", { pucUntil: ago(10) }),
      vehicle("TN01OC3030", "Petrol car owned by an OCI cardholder", { ownerId: "oci1", ownerName: "Demo OCI Holdr", address: "7 Harbour View, Chennai 600004" }),
      vehicle("TN01FR4040", "Electric car owned by a foreign resident", { ownerId: "foreign1", ownerName: "Demo Foreign Resident", fuel: "electric", pucUntil: null, address: "2 Old Lane, Chennai 600009" }),
      // A licensed self-drive rental and an unlicensed private car, for the rental check.
      vehicle("TN01RC1111", "Self-drive rental car", { ownerId: "operator", ownerName: "Sample Rentals (operator)", use: "transport", fitnessUntil: ago(-200),
        rentalLicence: "Rent-a-cab licence TN/RAC/0001 (sample)" }),
      vehicle("TN01RC2222", "Self-drive rental scooter, insurance lapsed", { ownerId: "operator", ownerName: "Sample Rentals (operator)", use: "transport", fitnessUntil: ago(-200),
        insuranceUntil: ago(3), rentalLicence: "Rent-a-motorcycle licence TN/RAM/0002 (sample)" }),
      vehicle("TN01DL7777", "Dealer's CNG car", { ownerId: "dealer1", ownerName: "Demo Dealer", fuel: "cng" }),
    ],
    applications: [
      // Past its time limit but not yet escalated, so the applicant can try the button.
      app(1, "change-of-address", { stageStartedAt: ago(5), submittedAt: ago(5) }),
      // Late and escalated by the applicant four days ago, so the climb can be seen.
      app(2, "transfer-of-ownership", { stageStartedAt: ago(8), submittedAt: ago(8),
        escalations: [{ raisedAt: ago(4), raisedBy: "citizen1", stageIndex: 0, resolvedAt: null,
          responses: [{ at: ago(3), by: "rto1", level: 0, note: "Asked the clerk desk to clear it today." }] }] }),
      app(3, "renewal-of-registration"),
      ...closed(100, 24, "clerk1", 1),
      ...closed(200, 24, "clerk2", 11),
      ...closed(300, 24, "clerk3", 15),
      ...sample.applications,
    ],
    complaints: [
      { id: "C1", officerId: "clerk2", applicationNo: "DEMO-000200", raisedBy: "citizen1",
        text: "Asked to visit the office although the service is online.", status: "open", decidedBy: null, finding: null },
      ...sample.complaints,
    ],
    // A case that has completed every step before offboarding, so vacancies can be shown.
    cases: [{
      id: "P1", officerId: "clerk3", step: "separation_ordered", openedBy: "hr1", orderedAt: ago(31),
      log: ([
        [150, "hr1", "open", "Repeated late files"],
        [145, "hr1", "start_plan", "90-day plan agreed"],
        [50, "rto1", "plan_not_met", "No improvement at the final check-in"],
        [42, "clerk3", "record_reply", "Reply filed by the officer"],
        [35, "hr1", "record_hearing", "Officer heard in person"],
        [31, "admin1", "order_separation", "Order recorded after hearing"],
      ] as const).map(([days, by, event, reason]) => ({ at: ago(days), by, event, reason })),
    }],
    vacancies: [],
    ...platformSeed(now, Object.values(LINES).map(([post]) => post).filter((p) => !p.includes("forest"))),
    discipline: [{
      id: "M1", officerId: "clerk2", severity: "minor", issuedBy: "approver1", issuedAt: ago(3), replyDue: ago(-12),
      charge: "Asked an applicant to visit the office although the service is online (sample).",
      step: "memo_issued", penalty: null, decidedBy: null, decidedAt: null,
      log: [{ at: ago(3), by: "approver1", what: "Memo (minor) issued", note: "Asked an applicant to visit the office although the service is online (sample)." }],
    }],
    attention: sample.attention,
  };
}

/** Deterministic pseudo-random numbers, so the sample figures are the same on every server. */
function random(seedValue: number) {
  let a = seedValue >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sixteen weeks of sample work in the other five offices, so the 360° view has regions,
 * desks and officers to compare. Each office has a pattern worth finding: a slow clerk in
 * Coimbatore, an inspection queue in Pollachi, an approval backlog growing in Madurai, a unit
 * office in Valparai with no office head and a recorded outage. All of it is synthetic.
 */
function sampleOffices(now: Date) {
  const rnd = random(20261217);
  const ms = now.getTime();
  const iso = (t: number) => new Date(t).toISOString();
  type Plan = { code: string; tag: string; perWeek: number; staff: [string, Role, number][]; growth?: number; noHead?: boolean };
  // [id suffix, role, speed factor: 1 normal, higher is slower]
  const plans: Plan[] = [
    { code: "TN2", tag: "Chennai NW", perWeek: 9, staff: [["a", "clerk", 0.8], ["b", "clerk", 0.9], ["i", "inspector", 1], ["p", "approver", 0.8]] },
    { code: "TN66", tag: "Coimbatore", perWeek: 12, staff: [["a", "clerk", 0.9], ["b", "clerk", 4.5], ["c", "clerk", 1], ["i", "inspector", 1.1], ["p", "approver", 1]] },
    { code: "TN41", tag: "Pollachi", perWeek: 5, staff: [["a", "clerk", 1], ["i", "inspector", 5], ["p", "approver", 1]] },
    { code: "TN633", tag: "Valparai", perWeek: 2, staff: [["a", "clerk", 1.4], ["p", "approver", 1.2]], noHead: true },
    { code: "TN64", tag: "Madurai", perWeek: 12, staff: [["a", "clerk", 1], ["b", "clerk", 1.1], ["i", "inspector", 1.2], ["p", "approver", 2.2]], growth: 2.2 },
  ];
  const POST: Partial<Record<Role, string>> = {
    clerk: "Assistant, licensing and registration", inspector: "Motor Vehicle Inspector",
    approver: "Assistant Regional Transport Officer", rto: "Regional Transport Officer, office head",
  };
  const DESK: Partial<Record<Role, string>> = { clerk: "Clerk", inspector: "Inspector", approver: "ARTO", rto: "RTO" };
  const users: User[] = [];
  const applications: Application[] = [];
  const complaints: Complaint[] = [];
  let n = 5000;
  for (const plan of plans) {
    const id = (s: string) => `s-${plan.code.toLowerCase()}-${s}`;
    const head = plan.noHead ? null : id("h");
    const approver = id("p");
    if (head) users.push({ id: head, name: `Sample RTO, ${plan.tag}`, role: "rto", office: plan.code, active: true, sample: true,
      post: POST.rto, reportsTo: "admin1", suspension: null });
    const speed: Record<string, number> = {};
    for (const [s, role, factor] of plan.staff) {
      const letter = plan.staff.filter(([, r]) => r === role).length > 1 ? ` ${s.toUpperCase()}` : "";
      users.push({ id: id(s), name: `Sample ${DESK[role]}${letter}, ${plan.tag}`, role, office: plan.code, active: true, sample: true,
        post: POST[role], reportsTo: role === "approver" ? (head ?? "admin1") : approver, suspension: null });
      speed[id(s)] = factor;
    }
    const roles = new Set(plan.staff.map(([, r]) => r));
    const services = SERVICES.filter((s) => s.stages.every((st) => roles.has(st.role)));
    const staffFor = (role: Role) => plan.staff.filter(([, r]) => r === role).map(([s]) => id(s));
    for (let day = 112; day >= 0; day--) {
      const expected = plan.perWeek / 7;
      const count = Math.floor(expected + rnd());
      for (let k = 0; k < count; k++) {
        const service = services[Math.floor(rnd() * services.length)]!;
        const submitted = ms - day * DAY - Math.floor(rnd() * 8) * 3_600_000;
        const history: Application["history"] = [];
        let t = submitted;
        let open: { index: number; assignee: string | null; startedAt: number } | null = null;
        for (const [index, stage] of service.stages.entries()) {
          const pool = staffFor(stage.role);
          const actor = pool[Math.floor(rnd() * pool.length)]!;
          // Where a backlog is building, the desk slows a little more each week of the last six.
          const recent = plan.growth && stage.role === "approver" ? 1 + plan.growth * Math.max(0, (submitted - (ms - 42 * DAY)) / (42 * DAY)) * 2 : 1;
          const duration = stage.slaDays * DAY * speed[actor]! * recent * (0.3 + rnd() * 0.95);
          if (t + duration > ms) { open = { index, assignee: rnd() < 0.82 ? actor : null, startedAt: t }; break; }
          history.push({ role: stage.role, action: "forward", actorId: actor, startedAt: iso(t), endedAt: iso(t + duration),
            breached: slaState(new Date(t), stage.slaDays, new Date(t + duration)) === "breached", excused: false });
          t += duration;
        }
        const rejected = !open && rnd() < 0.05;
        if (rejected) history[history.length - 1]!.action = "reject";
        const app: Application = {
          no: `DEMO-${String(++n).padStart(6, "0")}`, service: service.slug, applicantId: "archive",
          vehicle: `TN${plan.code.slice(2, 4).padStart(2, "0")}SZ${String(n).slice(-4)}`, office: plan.code,
          status: open ? "in_progress" : rejected ? "rejected" : "approved",
          stageIndex: open ? open.index : service.stages.length - 1, assigneeId: open?.assignee ?? null,
          stageStartedAt: iso(open ? open.startedAt : t), submittedAt: iso(submitted), note: null,
          outage: open && plan.code === "TN633" && rnd() < 0.5 ? "Network outage at the unit office (sample)" : null,
          history, checks: [], request: {}, escalations: [], returnItems: [], verified: {}, consents: [], version: 1,
        };
        // Some applicants escalate a late file two working days after the time limit.
        if (open) {
          const sla = service.stages[open.index]!.slaDays;
          const raisedAt = open.startedAt + (sla + 3) * DAY;
          if (raisedAt < ms && rnd() < 0.4) app.escalations.push({ raisedAt: iso(raisedAt), raisedBy: "archive", stageIndex: open.index, responses: [], resolvedAt: null });
        }
        // Complaints follow late handling.
        const lateStage = history.find((h) => h.breached);
        if (lateStage && rnd() < 0.12) {
          const r = rnd();
          complaints.push({ id: `C${complaints.length + 100}`, officerId: lateStage.actorId, applicationNo: app.no, raisedBy: "archive",
            text: "Sample complaint about a delay.", status: r < 0.5 ? "open" : r < 0.8 ? "confirmed" : "dismissed",
            decidedBy: r < 0.5 ? null : head ?? "admin1", finding: r < 0.5 ? null : "Sample finding." });
        }
        applications.push(app);
      }
    }
  }
  // One note already answered, one waiting, so the process can be followed.
  const lateIn = (code: string) => applications.filter((a) => a.office === code && a.status === "in_progress"
    && slaState(new Date(a.stageStartedAt), serviceBySlug(a.service)!.stages[a.stageIndex]!.slaDays, now) === "breached").map((a) => a.no).slice(0, 50);
  const at = (days: number) => iso(ms - days * DAY);
  const attention: AttentionNote[] = [
    { id: "AN1", raisedBy: "leader1", raisedAt: at(20), to: "s-tn66-h", office: "TN66", region: null, category: null, files: lateIn("TN66"),
      text: "Many files at the Coimbatore clerk desk are past their time limit. Please clear them in order of age and report.",
      ackDue: at(5), replyDue: at(-7), status: "answered", log: [
        { at: at(20), by: "leader1", what: "Note sent", note: "Many files at the Coimbatore clerk desk are past their time limit. Please clear them in order of age and report." },
        { at: at(16), by: "s-tn66-h", what: "Acknowledged", note: "Received; reviewing the desk queue." },
        { at: at(6), by: "s-tn66-h", what: "Action taken report", note: "Work redistributed from one desk to two others for four weeks; the officer concerned is on an improvement plan. Remaining files to be cleared within 20 days." },
      ] },
    { id: "AN2", raisedBy: "leader1", raisedAt: at(4), to: "s-tn64-h", office: "TN64", region: null, category: null, files: lateIn("TN64"),
      text: "The approval backlog in Madurai has been growing for five weeks. Please set out how it will be cleared.",
      ackDue: at(-11), replyDue: null, status: "open", log: [
        { at: at(4), by: "leader1", what: "Note sent", note: "The approval backlog in Madurai has been growing for five weeks. Please set out how it will be cleared." },
      ] },
  ];
  return { users, applications, complaints, attention };
}

// The store lives on globalThis so it survives hot reloads in development. Its
// shape is fingerprinted, so a reload that adds new data rebuilds it instead of
// serving an old object that lacks the new fields.
export const SHAPE = Object.keys(seed()).sort().join(",");
const holder = globalThis as unknown as { __vahanStore?: Store; __vahanShape?: string; __vahanVersion?: number };

/** Time limits as published, before any approved change. */
const BASE_SLA = Object.fromEntries(SERVICES.map((s) => [s.slug, s.stages.map((st) => st.slaDays)]));
function applySla(store: Store): void {
  for (const s of SERVICES) s.stages.forEach((st, i) => { st.slaDays = store.sla[s.slug]?.[i] ?? BASE_SLA[s.slug]![i]!; });
}

/** The saved form of the store. Document files are left out; they are stored apart. */
export function snapshot(): string {
  return JSON.stringify(db(), (key, value) => (key === "bytes" ? undefined : value));
}

/** Replaces the store with a saved one, at the version it was saved as. */
export function restore(json: string, version: number): void {
  holder.__vahanStore = JSON.parse(json) as Store;
  holder.__vahanShape = SHAPE;
  holder.__vahanVersion = version;
  applySla(holder.__vahanStore);
}

/** Version of the saved store this copy was loaded from; -1 when it may hold unsaved or discarded changes. */
export const localVersion = () => holder.__vahanVersion ?? -1;
export const setLocalVersion = (v: number) => { holder.__vahanVersion = v; };
/** Starts again from the sample data, for a store that is new or could not be read. */
export function reseed(): void {
  holder.__vahanStore = seed();
  holder.__vahanShape = SHAPE;
  applySla(holder.__vahanStore);
}
export const db = (): Store => {
  if (!holder.__vahanStore || holder.__vahanShape !== SHAPE) {
    holder.__vahanStore = seed();
    holder.__vahanShape = SHAPE;
  }
  return holder.__vahanStore;
};

export const findUser = (id: string | null | undefined) => db().users.find((u) => u.id === id && u.active);

/** What the systems hold about an applicant: Aadhaar if any, and the identity route. */
export function applicantFacts(person: User): Applicant {
  return {
    kind: person.profile?.identity ?? "aadhaar",
    aadhaar: db().aadhaar[person.id] ?? null,
    visaUntil: person.profile?.visaUntil ?? null,
  };
}

/** Something a person can apply about, as the service page shows it. */
export interface Subject { id: string; title: string; detail: string; icon: string }

/** What this person can make this request about. */
export function subjectsFor(service: Service, person: User): Subject[] {
  const store = db();
  if (!service.audience.includes(person.role)) return [];
  if (service.subject === "vehicle") {
    return store.vehicles.filter((v) => v.ownerId === person.id).map((v) => ({ id: v.regNo, title: v.description, detail: v.regNo, icon: "car" }));
  }
  if (service.subject === "new_vehicle") {
    return store.stock.filter((v) => v.dealerId === person.id).map((v) => ({ id: v.chassis, title: v.model, detail: v.tempRegNo ? `${v.chassis} · temp ${v.tempRegNo}` : v.chassis, icon: "plus" }));
  }
  if (service.subject === "other_state") {
    return store.otherState.filter((v) => v.ownerId === person.id).map((v) => ({ id: v.regNo, title: v.model, detail: v.regNo, icon: "swap" }));
  }
  const held = store.licences.filter((l) => l.holderId === person.id);
  if (service.slug === "learner-licence") return [{ id: `NEW-${person.id.toUpperCase()}`, title: "New licence", detail: held.length ? `You hold ${held.flatMap((l) => l.classes).join(", ")}` : "No licence yet", icon: "plus" }];
  const want = service.slug === "driving-test" ? "learner" : "driving";
  return held.filter((l) => l.kind === want).map((l) => ({ id: l.no, title: want === "learner" ? "Learner's licence" : "Driving licence", detail: `${l.no} · ${l.classes.join(", ")}`, icon: "file" }));
}

/** The register-first checks for one request, before anything is typed. */
export function checksFor(service: Service, person: User, subject: string, answers: Record<string, string>): { checks: Check[]; lenderId: string | null } {
  const store = db();
  if (!subjectsFor(service, person).some((s) => s.id === subject)) {
    throw new RuleError(service.subject === "vehicle" ? "This vehicle is not registered in your name." : "Not available to you.");
  }
  const applicant = applicantFacts(person);
  if (service.subject === "vehicle") {
    const v = store.vehicles.find((x) => x.regNo === subject)!;
    const dues = duesChecks(service.slug, v.regNo, store.challans, store.tolls);
    return { checks: [...requirements(service.slug, v, answers, applicant), ...dues], lenderId: v.financierId };
  }
  if (service.subject === "new_vehicle") {
    return { checks: newVehicleChecks(service.slug, store.stock.find((x) => x.chassis === subject)!, answers), lenderId: null };
  }
  if (service.subject === "other_state") {
    const v = store.otherState.find((x) => x.regNo === subject)!;
    return { checks: reRegistrationChecks(v, DEMO_OFFICE.slice(0, 2), answers, applicant), lenderId: v.financierId };
  }
  return { checks: licenceChecks(service.slug, store.licences.filter((l) => l.holderId === person.id), answers, applicant), lenderId: null };
}

export function submitApplication(
  actor: User,
  service: string,
  vehicle: string,
  answers: Record<string, string | undefined> = {},
  references: Record<string, string | undefined> = {},
): Application {
  if (actor.role !== "citizen" && actor.role !== "dealer") throw new RuleError("Only applicants can apply.");
  const svc = serviceBySlug(service);
  if (!svc) throw new RuleError("Unknown service.");
  if (!svc.audience.includes(actor.role)) throw new RuleError("This service is not open to you.");
  const store = db();
  const open = store.applications.find(
    (a) => a.vehicle === vehicle && a.service === service && (a.status === "in_progress" || a.status === "with_applicant"),
  );
  // Repeat submissions return the existing file, so retries are safe.
  if (open) {
    if (open.applicantId !== actor.id) throw new RuleError("A request for this vehicle is already open.");
    return open;
  }
  const applicant = applicantFacts(actor);
  const chosen = cleanAnswers(service, answers, applicant);
  const request: Record<string, string> = { ...chosen };
  const found = checksFor(svc, actor, vehicle, chosen);
  const attach: StoredDocument[] = [];
  const checks = found.checks.map((c) => {
    if (c.status === "blocked") throw new RuleError(`${c.label}: ${c.detail}`);
    if (c.value) request[c.key] = c.value;
    if (c.status !== "upload") return c;
    if (isFileItem(c.key)) {
      const doc = pendingDocument(actor, service, vehicle, c.key);
      if (!doc) throw new RuleError(`${c.label}: upload the document first.`);
      attach.push(doc);
      return { ...c, doc: doc.id, detail: `File: ${doc.name} (${sizeText(doc.size)})` };
    }
    const given = references[c.key]?.trim().replace(/\s+/g, " ").slice(0, c.key === "new_address" ? 200 : 60);
    if (!given) throw new RuleError(`${c.label} is required.`);
    request[c.key] = given;
    return { ...c, detail: `Given: ${given}` };
  });
  let buyerId: string | null = null;
  if (request.buyer_mobile) {
    const mobile = request.buyer_mobile.replace(/[\s-]/g, "").replace(/^(\+91|0)/, "");
    const buyer = store.users.find((u) => u.active && u.profile?.mobile === mobile);
    if (!buyer) throw new RuleError("No registered person has that mobile number. Ask the buyer to register first.");
    if (buyer.id === actor.id) throw new RuleError("The buyer cannot be the seller.");
    if (buyer.profile?.identity === "foreign_resident" && (!buyer.profile.visaUntil || new Date(buyer.profile.visaUntil) < new Date())) {
      throw new RuleError("The buyer's visa or FRRO registration has expired; they must renew it first.");
    }
    buyerId = buyer.id;
  }
  const consents: Application["consents"] = checks
    .filter((c) => c.status === "consent")
    .map((c) => ({ party: c.party!, userId: c.party === "buyer" ? buyerId! : found.lenderId ?? "financier1", givenAt: null }));
  if (store.applications.length >= 5000) throw new RuleError("Demo capacity reached. Restart to reset.");
  const at = new Date().toISOString();
  const created: Application = {
    no: `DEMO-${String(store.applications.length + 1000).padStart(6, "0")}`,
    service, applicantId: actor.id, vehicle, office: intakeOffice().code, status: "in_progress",
    stageIndex: 0, assigneeId: null, stageStartedAt: at, submittedAt: at, note: null, outage: null,
    history: [], checks, request, escalations: [], returnItems: [], verified: {}, consents, version: 1,
  };
  store.applications.push(created);
  for (const d of attach) d.appNo = created.no;
  return created;
}

export function saveApplication(next: Application): void {
  const store = db();
  store.applications[store.applications.findIndex((a) => a.no === next.no)] = next;
  if (next.status !== "approved") return;
  // Approval changes the register, so the next request starts from the new facts.
  const buyerId = next.consents.find((c) => c.party === "buyer")?.userId;
  const buyer = store.users.find((u) => u.id === buyerId);
  const year = (n: number) => { const d = new Date(); d.setFullYear(d.getFullYear() + n); return d.toISOString(); };
  const number = (series: string) => `${DEMO_OFFICE}${series}${String(++store.serial).padStart(4, "0")}`;
  const nv = store.stock.find((x) => x.chassis === next.vehicle);
  if (next.service === "new-registration" && nv && buyer) {
    store.vehicles.push({
      regNo: number("NR"), ownerId: buyer.id, ownerName: buyer.name, fatherName: store.aadhaar[buyer.id]?.careOf?.replace(/^(S|D|W|C)\/O\s*/i, "") ?? "",
      address: store.aadhaar[buyer.id]?.address ?? buyer.profile?.address ?? "", description: nv.model, use: nv.use, fuel: nv.fuel,
      registrationUntil: year(15), insuranceUntil: nv.insuranceUntil!, pucUntil: nv.fuel === "electric" ? null : year(1),
      fitnessUntil: nv.use === "transport" ? year(2) : null, taxUntil: year(15), financierId: null, rentalLicence: null,
    });
    store.stock.splice(store.stock.indexOf(nv), 1);
    return;
  }
  if (next.service === "temporary-registration" && nv) {
    nv.tempRegNo = `${DEMO_OFFICE}T${String(++store.serial).padStart(4, "0")}`;
    nv.tempUntil = new Date(Date.now() + (next.request.why === "body" ? 182 : 30) * 86_400_000).toISOString();
    return;
  }
  const ov = store.otherState.find((x) => x.regNo === next.vehicle);
  if (next.service === "re-registration" && ov) {
    const owner = store.users.find((u) => u.id === ov.ownerId)!;
    store.vehicles.push({
      regNo: number("RR"), ownerId: ov.ownerId, ownerName: owner.name, fatherName: "", address: next.request.new_address ?? owner.profile?.address ?? "",
      description: ov.model, use: ov.use, fuel: ov.fuel, registrationUntil: year(5), insuranceUntil: ov.insuranceUntil, pucUntil: ov.pucUntil,
      fitnessUntil: null, taxUntil: year(10), financierId: ov.financierId, rentalLicence: null,
    });
    store.otherState.splice(store.otherState.indexOf(ov), 1);
    return;
  }
  const applicant = store.users.find((u) => u.id === next.applicantId);
  if (next.service === "learner-licence" && applicant) {
    store.licences.push({ no: `${DEMO_OFFICE}L${new Date().getFullYear()}${String(++store.serial).padStart(6, "0")}`, holderId: applicant.id, kind: "learner",
      classes: [next.request.class ?? "LMV"], issuedAt: new Date().toISOString(), validUntil: new Date(Date.now() + 182 * 86_400_000).toISOString(),
      address: next.request.new_address ?? "", idpUntil: null });
    return;
  }
  const lic = store.licences.find((l) => l.no === next.vehicle);
  if (lic) {
    if (next.service === "driving-test") Object.assign(lic, { kind: "driving", no: lic.no.replace("L", "DL"), issuedAt: new Date().toISOString(), validUntil: year(20) });
    if (next.service === "dl-renewal") lic.validUntil = year(next.request.over40 === "yes" ? 5 : 10);
    if (next.service === "dl-address-change" && next.request.new_address) lic.address = next.request.new_address;
    if (next.service === "international-permit") lic.idpUntil = new Date(Math.min(Date.parse(year(1)), Date.parse(lic.validUntil))).toISOString();
    return;
  }
  const v = store.vehicles.find((x) => x.regNo === next.vehicle);
  if (!v) return;
  if (next.service === "transfer-of-ownership") v.ownerId = next.consents.find((c) => c.party === "buyer")?.userId ?? v.ownerId;
  if (next.service === "add-hypothecation") v.financierId = next.consents.find((c) => c.party === "financier")?.userId ?? v.financierId;
  if (next.service === "remove-hypothecation") v.financierId = null;
  if (next.service === "change-of-address" && next.request.new_address) v.address = next.request.new_address;
  if (next.service === "name-correction" && next.request.new_value) {
    if (next.request.field === "father") v.fatherName = next.request.new_value;
    else v.ownerName = next.request.new_value;
  }
  if (next.service === "no-objection-certificate") v.noc = { to: next.request.to_state ?? "other state", issuedAt: new Date().toISOString() };
  if (next.service === "renewal-of-registration") {
    // Private vehicle registration is renewed for five years (CMVR rule 52).
    const until = new Date(v.registrationUntil);
    until.setFullYear(until.getFullYear() + 5);
    v.registrationUntil = until.toISOString();
  }
}

export function offboard(caseId: string): void {
  const store = db();
  const c = store.cases.find((x) => x.id === caseId);
  const officer = c && store.users.find((u) => u.id === c.officerId);
  if (!c || c.step !== "offboarded" || !officer?.office) throw new RuleError("Case is not ready for offboarding.");
  separate(officer, caseId);
}

/** The officer leaves: access ends, their files go back to the queue, and a vacancy opens. */
function separate(officer: User, caseId: string): void {
  const store = db();
  officer.active = false;
  officer.suspension = null;
  for (const u of store.users) if (u.reportsTo === officer.id) u.reportsTo = officer.reportsTo ?? null;
  store.applications = store.applications.map((a) => (a.assigneeId === officer.id ? { ...a, assigneeId: null } : a));
  store.vacancies.push({
    id: `V${store.vacancies.length + 1}`,
    role: officer.role,
    office: officer.office,
    openedAt: new Date().toISOString(),
    caseId, post: officer.post, reportsTo: officer.reportsTo ?? null,
    filledBy: null,
  });
}

const staffById = (id: string) => {
  const u = db().users.find((x) => x.id === id);
  if (!u || !u.reportsTo && u.role !== "state_admin") throw new RuleError("Unknown officer.");
  return u;
};

export function memo(actor: User, officerId: string, severity: Severity, charge: string): DisciplineCase {
  const store = db();
  if (store.discipline.length >= 500) throw new RuleError("Demo capacity reached. Restart to reset.");
  const c = issueMemo(store.users, actor, staffById(officerId), severity, charge, `M${store.discipline.length + 1}`);
  store.discipline.push(c);
  return c;
}

export function disciplineStep(actor: User, id: string, event: DisciplineEvent, note: string, penalty?: string): DisciplineCase {
  const store = db();
  const i = store.discipline.findIndex((c) => c.id === id);
  if (i < 0) throw new RuleError("Case not found.");
  const next = advanceDiscipline(store.users, actor, store.discipline[i]!, event, note, penalty);
  store.discipline[i] = next;
  // A decision or a successful appeal ends any suspension pending this charge.
  const officer = store.users.find((u) => u.id === next.officerId)!;
  if ((next.step === "decided" || next.step === "closed") && officer.suspension?.caseId === next.id && !(next.penalty && SEPARATING.includes(next.penalty))) officer.suspension = null;
  return next;
}

/** After the appeal period, removal or dismissal takes effect. */
export function enforceSeparation(actor: User, id: string): void {
  const store = db();
  const c = store.discipline.find((x) => x.id === id);
  if (!c || !separationDue(c)) throw new RuleError("The order cannot take effect yet: the appeal period has not ended.");
  if (!onDuty(actor) || (actor.role !== "hr" && actor.role !== "state_admin")) throw new RuleError("Only HR or the state can carry out the order.");
  const officer = store.users.find((u) => u.id === c.officerId)!;
  c.step = "separated";
  c.log.push({ at: new Date().toISOString(), by: actor.id, what: "Order carried out; access ended", note: PENALTY_LABEL[c.penalty!] });
  if (officer.office) separate(officer, c.id);
  else { officer.active = false; officer.suspension = null; }
}

export function suspendOfficer(actor: User, officerId: string, note: string, caseId: string): void {
  const store = db();
  const officer = staffById(officerId);
  officer.suspension = suspend(store.users, actor, officer, note, store.discipline.find((c) => c.id === caseId));
  // Files they hold go back to the queue so applicants are not left waiting.
  store.applications = store.applications.map((a) => (a.assigneeId === officer.id ? { ...a, assigneeId: null, version: a.version + 1 } : a));
  store.discipline.find((c) => c.id === caseId)!.log.push({ at: officer.suspension.at, by: actor.id, what: "Suspended pending the charge", note: officer.suspension.reason });
}

export function reviewSuspended(actor: User, officerId: string, extend: boolean, note: string): void {
  const store = db();
  const officer = staffById(officerId);
  const caseId = officer.suspension?.caseId;
  officer.suspension = reviewSuspension(store.users, actor, officer, extend, note);
  store.discipline.find((c) => c.id === caseId)?.log.push({ at: new Date().toISOString(), by: actor.id, what: extend ? "Suspension extended" : "Suspension revoked", note: note.trim().slice(0, 500) });
}

export function fillVacancy(vacancyId: string): User {
  const store = db();
  const vacancy = store.vacancies.find((v) => v.id === vacancyId && !v.filledBy);
  if (!vacancy) throw new RuleError("Vacancy is not open.");
  const n = store.users.filter((u) => u.id.startsWith("hire")).length + 1;
  const hired: User = { ...user(`hire${n}`, `Demo New Hire ${n}`, vacancy.role, vacancy.office), post: vacancy.post, reportsTo: vacancy.reportsTo ?? null, suspension: null };
  store.users.push(hired);
  vacancy.filledBy = hired.id;
  return hired;
}

const MOBILE = /^[6-9][0-9]{9}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;

/** Validates and saves an applicant's contact details. */
export function saveProfile(actor: User, input: { mobile: string; email: string; address: string; sms: boolean; email_alerts: boolean }): void {
  const target = db().users.find((u) => u.id === actor.id);
  if (!target?.profile) throw new RuleError("Only applicants have a profile.");
  const mobile = input.mobile.replace(/[\s-]/g, "").replace(/^(\+91|0)/, "");
  const email = input.email.trim();
  const address = input.address.trim().replace(/\s+/g, " ");
  if (!MOBILE.test(mobile)) throw new RuleError("Enter a 10-digit Indian mobile number.");
  if (email && !EMAIL.test(email)) throw new RuleError("Enter a valid email address, or leave it empty.");
  if (address.length < 10 || address.length > 200) throw new RuleError("Enter the full address (10 to 200 characters).");
  if (input.email_alerts && !email) throw new RuleError("Add an email address to get email alerts.");
  target.profile = { ...target.profile, mobile, email, address, alerts: { sms: input.sms, email: input.email_alerts } };
}

export function signOutEverywhere(actor: User, now = Date.now()): void {
  const target = db().users.find((u) => u.id === actor.id);
  if (!target?.profile) throw new RuleError("Only applicants have a profile.");
  target.profile = { ...target.profile, sessionsValidAfter: now };
}

/** Vehicles whose dues this person may see and pay: their own. */
const ownVehicle = (person: User, regNo: string) => {
  const v = db().vehicles.find((x) => x.regNo === regNo && x.ownerId === person.id);
  if (!v) throw new RuleError("This vehicle is not registered in your name.");
  return v;
};

/**
 * Records a payment. The prototype moves no money: in production this happens
 * only after the payment gateway confirms, and the receipt is the gateway's.
 */
export function payDue(person: User, kind: Receipt["kind"], regNo: string, ref: string): Receipt {
  const store = db();
  const v = ownVehicle(person, regNo);
  let amount = 0;
  if (kind === "tax") {
    const tax = taxStatus(v);
    if (tax.mode !== "quarterly" || !tax.due) throw new RuleError("No tax is due for this vehicle now.");
    amount = tax.amount + tax.penalty;
    v.taxUntil = nextQuarter(v.taxUntil);
    ref = `Quarter to ${v.taxUntil.slice(0, 10)}${tax.penalty ? `, incl. late penalty ₹${tax.penalty}` : ""}`;
  } else if (kind === "challan") {
    const c = store.challans.find((x) => x.no === ref && x.regNo === regNo);
    if (!c || c.status === "paid") throw new RuleError("Challan not found or already paid.");
    if (c.status === "court") throw new RuleError("This challan is with a court; it cannot be paid online.");
    c.status = "paid";
    amount = c.amount;
  } else {
    const t = store.tolls.find((x) => x.id === ref && x.regNo === regNo);
    if (!t || t.paid) throw new RuleError("Toll due not found or already paid.");
    t.paid = true;
    amount = t.amount;
  }
  const receipt: Receipt = { no: `DEMO-RCPT-${String(store.receipts.length + 1).padStart(5, "0")}`, regNo, kind, ref, amount, paidAt: new Date().toISOString(), by: person.id };
  store.receipts.push(receipt);
  return receipt;
}

/** Issues a travel pass for the holder's own vehicle or a licensed rental they are driving. */
export function issuePass(person: User, routeId: string, regNo: string, date: string, entry: string): TravelPass {
  const store = db();
  const route = routeById(routeId);
  if (!route) throw new RuleError("Unknown route.");
  const v = store.vehicles.find((x) => x.regNo === regNo);
  if (!v || (v.ownerId !== person.id && !v.rentalLicence)) throw new RuleError("Use your own vehicle or a licensed rental.");
  const check = passCheck(route, v, date, entry);
  if (check.verdict === "stop") throw new RuleError(check.lines.find((l) => !l.ok)!.detail);
  if (check.verdict === "exempt") throw new RuleError("No pass is needed for this vehicle on this route.");
  const existing = store.passes.find((p) => p.route === routeId && p.regNo === regNo && p.date === date);
  if (existing) return existing;
  const resident = isResident(route, regNo);
  const room = availability(route, store.passCaps[routeId]!, store.passes, date, entry, resident);
  if (room.left === 0) throw new RuleError(FULL[room.bound!]);
  if (store.passes.length >= 5000) throw new RuleError("Demo capacity reached. Restart to reset.");
  const pass: TravelPass = { no: `DEMO-PASS-${String(store.passes.length + 1).padStart(5, "0")}`, route: routeId, regNo, holderId: person.id, date, entry,
    issuedAt: new Date().toISOString(), resident, enteredAt: null, exitedAt: null, checkedBy: null };
  store.passes.push(pass);
  return pass;
}

/** Passes still available on a route for a date; null when there is no limit. */
export function passesLeft(routeId: string, date: string): number | null {
  const store = db();
  const cap = store.passCaps[routeId] && capFor(store.passCaps[routeId]!, date);
  if (cap === null || cap === undefined) return null;
  return Math.max(0, cap - store.passes.filter((p) => p.route === routeId && p.date === date).length);
}

const FULL = {
  day: "All passes for that day have been issued. Pick another date.",
  visitors: "Visitor passes for that day are used up; the rest are kept for local residents. Pick another date.",
  slot: "That entry slot is full. Pick another time.",
};

/** The state administrator sets a route's limits; every change is logged with a reason. */
export function setPassCap(person: User, routeId: string, limits: DailyCap, reason: string): void {
  if (!person.active || person.role !== "state_admin") throw new RuleError("Only the state administrator can set pass limits.");
  const route = routeById(routeId);
  if (!route) throw new RuleError("Unknown route.");
  const bounded = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0 && n <= 100_000);
  if (![limits.weekday, limits.weekend, limits.perSlot, limits.residentReserve].every(bounded)) throw new RuleError("Limits must be whole numbers from 0 to 100000, or blank for no limit.");
  if (limits.perSlot !== null && !route.slotMinutes) throw new RuleError("This route has no entry slots.");
  if (limits.residentReserve > Math.min(limits.weekday ?? Infinity, limits.weekend ?? Infinity)) throw new RuleError("The residents' reserve cannot exceed the day's limit.");
  if (limits.residentReserve > 0 && !route.residentPrefixes.length) throw new RuleError("No resident areas are set for this route.");
  if (!reason.trim()) throw new RuleError("Give a reason for the change.");
  const store = db();
  store.passCaps[routeId] = { ...limits };
  store.capLog.push({ route: routeId, cap: { ...limits }, by: person.id, at: new Date().toISOString(), reason: reason.trim().slice(0, 300) });
}

/** Today's date in India, as the checkpost sees it. */
export const todayIST = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** A checkpost officer records a vehicle entering or leaving the route on today's pass. */
export function recordCheckpost(person: User, passNo: string, event: "enter" | "exit", now = new Date()): TravelPass {
  if (!person.active || person.role !== "checkpost") throw new RuleError("Only checkpost officers record entries.");
  const pass = db().passes.find((p) => p.no === passNo);
  if (!pass) throw new RuleError("No such pass.");
  if (pass.date !== todayIST()) throw new RuleError(`This pass is for ${pass.date}, not today.`);
  if (event === "enter") {
    if (pass.enteredAt) throw new RuleError("Entry already recorded.");
    if (!canEnterNow(routeById(pass.route)!, now)) throw new RuleError("The route is closed for entry now; there is not enough time to get through before closing.");
    pass.enteredAt = now.toISOString();
  } else {
    if (!pass.enteredAt) throw new RuleError("Record the entry first.");
    if (pass.exitedAt) throw new RuleError("Exit already recorded.");
    pass.exitedAt = now.toISOString();
  }
  pass.checkedBy = person.id;
  return pass;
}

/** The owner contests a challan; it goes to the virtual court and stays unpaid until decided. */
export function contestChallan(person: User, regNo: string, no: string, reason: string): void {
  ownVehicle(person, regNo);
  const c = db().challans.find((x) => x.no === no && x.regNo === regNo);
  if (!c || c.status !== "pending") throw new RuleError("Only an unpaid challan can be contested.");
  if (!reason.trim()) throw new RuleError("Say why you contest it.");
  c.status = "court";
  c.contested = reason.trim().slice(0, 300);
}

/** The latest document uploaded for an item of a request not yet made. */
export function pendingDocument(person: User, service: string, subject: string, key: string): StoredDocument | undefined {
  return db().documents.findLast((d) => d.ownerId === person.id && d.service === service && d.subject === subject && d.key === key && d.appNo === null);
}

/** The latest document uploaded for a returned item, after the return. */
export function returnedDocument(app: Application, key: string): StoredDocument | undefined {
  const returnedAt = app.history.findLast((h) => h.action === "return")?.endedAt ?? app.submittedAt;
  return db().documents.findLast((d) => d.appNo === app.no && d.key === key && d.uploadedAt >= returnedAt && !app.checks.some((c) => c.doc === d.id));
}

/** An applicant uploads a document for a request they are making, or for an item an officer sent back. */
export function storeDocument(
  person: User,
  where: { service: string; subject: string; key: string; appNo?: string },
  name: string,
  bytes: Uint8Array,
): StoredDocument {
  if (!person.active || (person.role !== "citizen" && person.role !== "dealer")) throw new RuleError("Only applicants upload documents.");
  if (!isFileItem(where.key)) throw new RuleError("That item does not take a document.");
  const store = db();
  let appNo: string | null = null;
  if (where.appNo) {
    const app = store.applications.find((a) => a.no === where.appNo && a.applicantId === person.id);
    if (!app || app.status !== "with_applicant" || !app.returnItems.includes(where.key)) throw new RuleError("That item was not sent back to you.");
    appNo = app.no;
    where = { ...where, service: app.service, subject: app.vehicle };
  } else if (!serviceBySlug(where.service) || !/^[A-Z0-9-]{4,24}$/.test(where.subject)) {
    throw new RuleError("Choose the service and vehicle first.");
  }
  const type = checkFile(bytes);
  // A cap per person keeps memory bounded in the demo; production quotas live in object storage.
  if (store.documents.filter((d) => d.ownerId === person.id).length >= 30) throw new RuleError("Too many uploads. Restart the demo to reset.");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const doc: StoredDocument = {
    id: randomUUID(), ownerId: person.id, service: where.service, subject: where.subject, key: where.key,
    name: safeName(name), type, size: bytes.length, sha256: hash, bytes, uploadedAt: new Date().toISOString(), appNo, views: [],
  };
  store.documents.push(doc);
  return doc;
}

/** Items whose current document this person has opened. */
export function viewedItems(app: Application, person: User): string[] {
  const docs = db().documents;
  return app.checks.filter((c) => c.doc && docs.find((d) => d.id === c.doc)?.views.some((v) => v.by === person.id)).map((c) => c.key);
}

/* ---------- Platform configuration: proposals, approval, archive ---------- */

const activeStaff = (id: string) => {
  const u = db().users.find((x) => x.id === id);
  if (!u || !u.active || !STAFF_ROLES.includes(u.role)) throw new RuleError("Pick an officer who is in service.");
  return u;
};
const regionById = (id: string | null) => db().regions.find((r) => r.id === id);

/** The affected records as they are now, to detect changes made after a proposal. */
function current(c: Change): string {
  const s = db();
  switch (c.kind) {
    case "sla": return JSON.stringify(serviceBySlug(c.service)?.stages.map((x) => x.slaDays) ?? null);
    case "reports_to": case "post": { const u = s.users.find((x) => x.id === c.officer); return JSON.stringify(u ? [u.reportsTo, u.post, u.active] : null); }
    case "region_rename": case "region_archive": case "region_restore": return JSON.stringify(regionById(c.id) ?? null);
    case "office_update": case "office_archive": case "office_restore": return JSON.stringify(s.offices.find((o) => o.code === c.code) ?? null);
    case "leader_set": case "leader_archive": case "leader_restore": return JSON.stringify(s.leaders.find((l) => l.id === c.id) ?? null);
    default: return "";
  }
}

/** A plain description of the change, for the approver. */
function describe(c: Change): string {
  const s = db();
  const who = (id: string) => s.users.find((u) => u.id === id)?.name ?? id;
  const where = (id: string | null) => (id ? regionById(id)?.name ?? id : "India");
  switch (c.kind) {
    case "sla": { const svc = serviceBySlug(c.service); return `Time limits for ${svc ? serviceName(svc, "en") : c.service}: ${svc?.stages.map((st, i) => `${st.role} ${st.slaDays}→${c.days[i]} days`).join(", ")}`; }
    case "reports_to": return `${who(c.officer)} to report to ${who(c.to)} (now ${who(s.users.find((u) => u.id === c.officer)?.reportsTo ?? "") || "nobody"})`;
    case "post": return `${who(c.officer)}: designation "${s.users.find((u) => u.id === c.officer)?.post ?? "none"}" → "${c.post}"`;
    case "designation_add": return `New designation "${c.name}"`;
    case "region_add": return `New ${c.type} "${c.name}" under ${where(c.parentId)}`;
    case "region_rename": return `Rename ${where(c.id)} to "${c.name}"`;
    case "region_archive": return `Archive ${regionById(c.id)?.kind ?? "region"} ${where(c.id)}`;
    case "region_restore": return `Restore ${where(c.id)}`;
    case "office_register": return `Register office ${c.code} "${c.name}" in ${where(c.regionId)}`;
    case "office_update": return `Office ${c.code}: name "${c.name}", region ${where(c.regionId)}`;
    case "office_archive": return `Archive office ${c.code}${c.transferTo ? `, moving its open files and staff to ${c.transferTo}` : ""}`;
    case "office_restore": return `Restore office ${c.code}`;
    case "leader_add": return `New ${c.level} entry for ${where(c.regionId)}`;
    case "leader_set": return `Entry ${c.id}: ${c.name ?? "name not set"}, ${c.designation ?? "designation not set"}, ${c.email ?? "no email"}`;
    case "leader_archive": return `Archive entry ${c.id}`;
    case "leader_restore": return `Restore entry ${c.id}`;
  }
}

/** Rules that depend on stored data; run when proposing and again when approving. */
function check(c: Change): void {
  const s = db();
  switch (c.kind) {
    case "sla": {
      const svc = serviceBySlug(c.service);
      if (!svc || svc.stages.length !== c.days.length) throw new RuleError("Give a time limit for every stage of the service.");
      if (svc.stages.every((st, i) => st.slaDays === c.days[i])) throw new RuleError("Nothing would change.");
      return;
    }
    case "reports_to": {
      if (REPORTING_LINES_FROZEN) throw new RuleError("Reporting lines are frozen. They change only through a release.");
      const officer = activeStaff(c.officer);
      const boss = activeStaff(c.to);
      if (officer.id === boss.id) throw new RuleError("An officer cannot report to themselves.");
      if (teamOf(s.users, officer.id).some((u) => u.id === boss.id)) throw new RuleError(`${boss.name} reports to ${officer.name}; that would make a loop.`);
      if (officer.reportsTo === boss.id) throw new RuleError("Nothing would change.");
      return;
    }
    case "post":
      activeStaff(c.officer);
      if (!s.designations.includes(c.post)) throw new RuleError("Pick a designation from the list, or propose a new one first.");
      return;
    case "designation_add":
      if (s.designations.some((d) => d.toLowerCase() === c.name.toLowerCase())) throw new RuleError("That designation exists.");
      return;
    case "region_add":
      if (!canParent(c.type, regionById(c.parentId))) throw new RuleError(`A ${c.type} cannot sit under that region.`);
      if (s.regions.some((r) => r.parentId === c.parentId && r.status === "active" && r.name.toLowerCase() === c.name.toLowerCase())) throw new RuleError("That name is already used there.");
      return;
    case "region_rename": {
      const r = regionById(c.id);
      if (!r || r.status !== "active") throw new RuleError("Region not found.");
      if (s.regions.some((x) => x.id !== r.id && x.parentId === r.parentId && x.status === "active" && x.name.toLowerCase() === c.name.toLowerCase())) throw new RuleError("That name is already used there.");
      return;
    }
    case "region_archive": {
      const r = regionById(c.id);
      if (!r || r.status !== "active") throw new RuleError("Region not found.");
      if (r.kind === "state") throw new RuleError("A state is not archived here.");
      const kids = s.regions.filter((x) => x.parentId === r.id && x.status === "active");
      if (kids.length) throw new RuleError(`Archive or move what is under it first: ${kids.map((k) => k.name).join(", ")}.`);
      const offices = s.offices.filter((o) => o.regionId === r.id && o.status === "active");
      if (offices.length) throw new RuleError(`Offices are registered here: ${offices.map((o) => o.code).join(", ")}. Archive or move them first.`);
      return;
    }
    case "region_restore": {
      const r = regionById(c.id);
      if (!r || r.status !== "archived") throw new RuleError("Region is not archived.");
      if (regionById(r.parentId)?.status !== "active") throw new RuleError("Restore the region above it first.");
      return;
    }
    case "office_register":
      if (s.offices.some((o) => o.code === c.code)) throw new RuleError("That code is registered (or archived; restore it instead). Codes are never reused.");
      if (regionById(c.regionId)?.status !== "active" || regionById(c.regionId)?.kind === "state") throw new RuleError("Pick an active district, city, town or village.");
      return;
    case "office_update": {
      const o = s.offices.find((x) => x.code === c.code);
      if (!o || o.status !== "active") throw new RuleError("Office not found.");
      if (regionById(c.regionId)?.status !== "active" || regionById(c.regionId)?.kind === "state") throw new RuleError("Pick an active district, city, town or village.");
      if (o.name === c.name && o.regionId === c.regionId) throw new RuleError("Nothing would change.");
      return;
    }
    case "office_archive": {
      const o = s.offices.find((x) => x.code === c.code);
      if (!o || o.status !== "active") throw new RuleError("Office not found.");
      const busy = s.applications.some((a) => a.office === o.code && (a.status === "in_progress" || a.status === "with_applicant")) ||
        s.users.some((u) => u.active && u.office === o.code);
      if (busy && !c.transferTo) throw new RuleError("It has open files or staff: pick the office that takes them over.");
      if (c.transferTo && (c.transferTo === o.code || s.offices.find((x) => x.code === c.transferTo)?.status !== "active")) throw new RuleError("Pick another active office to take over.");
      return;
    }
    case "office_restore": {
      const o = s.offices.find((x) => x.code === c.code);
      if (!o || o.status !== "archived") throw new RuleError("Office is not archived.");
      if (regionById(o.regionId)?.status !== "active") throw new RuleError("Restore its region first.");
      return;
    }
    case "leader_add":
      if (c.level !== "union" && regionById(c.regionId)?.status !== "active") throw new RuleError("Pick an active region.");
      return;
    case "leader_set": case "leader_archive": {
      const l = s.leaders.find((x) => x.id === c.id);
      if (!l || l.status !== "active") throw new RuleError("Entry not found.");
      return;
    }
    case "leader_restore":
      if (s.leaders.find((x) => x.id === c.id)?.status !== "archived") throw new RuleError("Entry is not archived.");
      return;
  }
}

function apply(p: Proposal, approver: User, at: string): void {
  const s = db();
  const c = p.change;
  const record = (snapshot: Record<string, unknown>): ArchiveRecord => ({ at, proposalId: p.id, reason: p.reason, proposedBy: p.proposedBy, approvedBy: approver.id, snapshot });
  switch (c.kind) {
    case "sla": s.sla[c.service] = c.days; applySla(s); return;
    case "reports_to": activeStaff(c.officer).reportsTo = c.to; return;
    case "post": activeStaff(c.officer).post = c.post; return;
    case "designation_add": s.designations.push(c.name); return;
    case "region_add": {
      const base = `${c.parentId}-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`.slice(0, 60);
      const id = s.regions.some((r) => r.id === base) ? `${base}-${s.regions.length}` : base;
      s.regions.push({ id, name: c.name, kind: c.type, parentId: c.parentId, status: "active", archived: null });
      return;
    }
    case "region_rename": regionById(c.id)!.name = c.name; return;
    case "region_archive": {
      const r = regionById(c.id)!;
      // Its entries in the "who is responsible" list are archived with it, and recorded.
      const leaders = s.leaders.filter((l) => l.regionId === r.id && l.status === "active");
      for (const l of leaders) { l.status = "archived"; l.archived = record({ withRegion: r.id, entry: structuredClone(l) }); }
      r.archived = record({ region: structuredClone(r), leadersArchived: leaders.map((l) => l.id) });
      r.status = "archived";
      return;
    }
    case "region_restore": { const r = regionById(c.id)!; r.status = "active"; r.archived = { ...r.archived!, snapshot: { ...r.archived!.snapshot, restoredAt: at, restoredBy: [p.proposedBy, approver.id] } }; return; }
    case "office_register": s.offices.push({ code: c.code, name: c.name, regionId: c.regionId, registeredAt: at, status: "active", archived: null }); return;
    case "office_update": { const o = s.offices.find((x) => x.code === c.code)!; o.name = c.name; o.regionId = c.regionId; return; }
    case "office_archive": {
      const o = s.offices.find((x) => x.code === c.code)!;
      const files = s.applications.filter((a) => a.office === o.code && (a.status === "in_progress" || a.status === "with_applicant"));
      const people = s.users.filter((u) => u.active && u.office === o.code);
      const staff = people.filter((u) => STAFF_ROLES.includes(u.role));
      const dealers = people.filter((u) => !STAFF_ROLES.includes(u.role));
      const closed = s.applications.filter((a) => a.office === o.code && !files.includes(a)).length;
      // Open files and staff move together, so nothing is left without an office; decided files keep the old code for the record.
      s.applications = s.applications.map((a) => (files.includes(a) ? { ...a, office: c.transferTo!, assigneeId: null, version: a.version + 1 } : a));
      for (const u of people) u.office = c.transferTo;
      o.archived = record({
        office: { code: o.code, name: o.name, regionId: o.regionId, registeredAt: o.registeredAt },
        transferTo: c.transferTo, filesMoved: files.map((a) => a.no), staffMoved: staff.map((u) => ({ id: u.id, post: u.post ?? u.role })),
        dealersMoved: dealers.map((u) => u.id),
        decidedFilesKept: closed,
      });
      o.status = "archived";
      return;
    }
    case "office_restore": { const o = s.offices.find((x) => x.code === c.code)!; o.status = "active"; o.archived = { ...o.archived!, snapshot: { ...o.archived!.snapshot, restoredAt: at, restoredBy: [p.proposedBy, approver.id] } }; return; }
    case "leader_add": s.leaders.push({ id: `L${s.leaders.length + 1}`, level: c.level, regionId: c.level === "union" ? null : c.regionId, name: null, designation: null, email: null, source: null, checkedOn: null, status: "active", archived: null }); return;
    case "leader_set": {
      const l = s.leaders.find((x) => x.id === c.id)!;
      Object.assign(l, { name: c.name, designation: c.designation, email: c.email, source: c.source, checkedOn: c.source ? at.slice(0, 10) : null });
      return;
    }
    case "leader_archive": { const l = s.leaders.find((x) => x.id === c.id)!; l.archived = record({ entry: structuredClone(l) }); l.status = "archived"; return; }
    case "leader_restore": { const l = s.leaders.find((x) => x.id === c.id)!; l.status = "active"; return; }
  }
}

/** A platform administrator proposes a change; it waits for the other administrator. */
export function propose(actor: User, change: Change, reason: string): Proposal {
  if (!isPlatformAdmin(actor)) throw new RuleError("Only platform administrators change the platform.");
  const s = db();
  const c = normalise(change);
  check(c);
  const target = targetOf(c);
  if (s.proposals.some((p) => p.status === "pending" && targetOf(p.change) === target)) throw new RuleError("A change to this is already waiting for approval.");
  if (s.proposals.filter((p) => p.status === "pending").length >= 200) throw new RuleError("Too many changes waiting. Approve or reject some first.");
  const p: Proposal = {
    id: `CH${s.proposals.length + 1}`, change: c, summary: describe(c), reason: cleanText(reason, 5, 500, "Reason"), before: current(c),
    proposedBy: actor.id, proposedAt: new Date().toISOString(), status: "pending", decidedBy: null, decidedAt: null, note: null,
  };
  s.proposals.push(p);
  return p;
}

/** The second administrator approves or rejects. Nobody approves their own change. */
export function decide(actor: User, id: string, approve: boolean, note: string, now = new Date()): Proposal {
  if (!isPlatformAdmin(actor)) throw new RuleError("Only platform administrators approve changes.");
  const p = db().proposals.find((x) => x.id === id);
  if (!p || p.status !== "pending") throw new RuleError("Nothing waiting with that number.");
  if (p.proposedBy === actor.id) throw new RuleError("Another administrator must approve your change.");
  const why = note.trim().slice(0, 500);
  if (!approve && why.length < 5) throw new RuleError("Say why you reject it.");
  const at = now.toISOString();
  if (approve) {
    if (current(p.change) !== p.before) throw new RuleError("This changed after it was proposed. Reject it and propose again.");
    check(p.change);
    apply(p, actor, at);
  }
  Object.assign(p, { status: approve ? "approved" : "rejected", decidedBy: actor.id, decidedAt: at, note: why || null });
  return p;
}

export function withdrawProposal(actor: User, id: string): void {
  const p = db().proposals.find((x) => x.id === id);
  if (!p || p.status !== "pending" || p.proposedBy !== actor.id) throw new RuleError("Only the proposer can withdraw a waiting change.");
  Object.assign(p, { status: "withdrawn", decidedBy: actor.id, decidedAt: new Date().toISOString() });
}

/** The office that takes new applications: the demo office, or whichever office took over its work when it was archived. */
export function intakeOffice(): Office {
  const s = db();
  let o = s.offices.find((x) => x.code === DEMO_OFFICE)!;
  const seen = new Set<string>();
  while (o.status === "archived" && !seen.has(o.code)) {
    seen.add(o.code);
    const next = s.offices.find((x) => x.code === o.archived?.snapshot.transferTo);
    if (!next) break;
    o = next;
  }
  return o;
}

/* ---------- Leaders: attention notes and the 360° view ---------- */

/** Sends a leader's attention note to the office head, or the Transport Commissioner for a region. */
export function raiseAttention(actor: User, scope: { office: string | null; region: string | null; category: string | null }, text: string): AttentionNote {
  const s = db();
  if (!isLeader(actor)) throw new RuleError("Only a leader can send an attention note.");
  if (scope.office && !s.offices.some((o) => o.code === scope.office && o.status === "active")) throw new RuleError("Unknown office.");
  if (scope.region && !s.regions.some((r) => r.id === scope.region)) throw new RuleError("Unknown region.");
  const data = insightData(actor);
  const facts = data.facts.filter((f) => (!scope.office || f.office === scope.office)
    && (!scope.category || f.category === scope.category) && f.status === "open" && f.late);
  const region = scope.region;
  const inRegion = region ? new Set(officesUnder(region)) : null;
  const files = facts.filter((f) => !inRegion || inRegion.has(f.office)).sort((a, b) => b.lateDays - a.lateDays).map((f) => f.no);
  const note = raiseNote(s.attention, actor, addresseeFor(s.users, scope.office), { ...scope, files }, text);
  s.attention.push(note);
  return note;
}

export function attentionStep(actor: User, id: string, event: NoteEvent, note: string): void {
  const s = db();
  const i = s.attention.findIndex((n) => n.id === id);
  if (i < 0) throw new RuleError("Unknown note.");
  s.attention[i] = noteStep(s.attention[i]!, actor, event, note, s.users);
}

function officesUnder(regionId: string): string[] {
  const s = db();
  const ids = new Set([regionId]);
  for (let grew = true; grew;) {
    grew = false;
    for (const r of s.regions) if (r.parentId && ids.has(r.parentId) && !ids.has(r.id)) { ids.add(r.id); grew = true; }
  }
  return s.offices.filter((o) => ids.has(o.regionId)).map((o) => o.code);
}

/**
 * The anonymised dataset behind the 360° view, limited to what the viewer oversees:
 * a leader their region, the office head their office, state roles everything.
 */
export function insightData(viewer: User, now = new Date()): Dataset {
  const s = db();
  if (!canSeeInsights(viewer)) throw new RuleError("Not available for this role.");
  const t = now.getTime();
  const root: Node = viewer.role === "rto" && viewer.office ? { type: "office", id: viewer.office }
    : { type: "region", id: viewer.scope && s.regions.some((r) => r.id === viewer.scope) ? viewer.scope : s.regions.find((r) => r.kind === "state")?.id ?? "tn" };
  const offices = s.offices.filter((o) => o.status === "active");
  const allowed = new Set(root.type === "office" ? [root.id] : officesUnder(root.id));
  const categoryOf = (slug: string) => serviceBySlug(slug)?.category ?? "rc";
  const facts: Fact[] = [];
  const events: Dataset["events"] = [];
  for (const a of s.applications) {
    if (!allowed.has(a.office)) continue;
    const svc = serviceBySlug(a.service);
    if (!svc) continue;
    const open = a.status === "in_progress";
    const stage = open ? svc.stages[a.stageIndex] : undefined;
    const late = !!stage && slaState(new Date(a.stageStartedAt), stage.slaDays, now) === "breached";
    const lastAct = a.history.findLast((h) => h.action === "forward" || h.action === "reject");
    const decided = (a.status === "approved" || a.status === "rejected") && lastAct ? Date.parse(lastAct.endedAt) : a.status === "withdrawn" ? Date.parse(a.stageStartedAt) : null;
    const charter = svc.stages.reduce((n, st) => n + st.slaDays, 0);
    const days = decided && a.status !== "withdrawn" ? (decided - Date.parse(a.submittedAt)) / DAY : null;
    const esc = open ? openEscalation(a) : undefined;
    facts.push({
      no: a.no, office: a.office, service: a.service, category: categoryOf(a.service),
      status: open ? "open" : a.status === "with_applicant" ? "waiting" : a.status as "approved" | "rejected" | "withdrawn",
      stage: stage?.role ?? null, assignee: open ? a.assigneeId : null, submitted: Date.parse(a.submittedAt), decided,
      late, lateDays: late ? Math.floor((t - Date.parse(a.stageStartedAt)) / DAY) - stage!.slaDays : 0,
      onTime: days === null ? null : days <= charter * 1.4 + 2, days: days === null ? null : Math.round(days * 10) / 10,
      esc: esc ? levelOf(esc, now).level : null, outage: !!a.outage, attention: open && !!underAttention(s.attention, a),
    });
    for (const h of a.history) if (h.action !== "resubmit" && !h.excused && Date.parse(h.endedAt) > t - 365 * DAY)
      events.push({ actor: h.actorId, at: Date.parse(h.endedAt), breached: h.breached, office: a.office, category: categoryOf(a.service) });
  }
  const appOffice = new Map(s.applications.map((a) => [a.no, a]));
  const CATEGORY: Record<string, string> = { rc: "Vehicle & RC", loan: "Loan & NOC", new: "New registration", licence: "Driving licence" };
  return {
    now: t, root,
    regions: s.regions.filter((r) => r.status === "active").map(({ id, name, kind, parentId }) => ({ id, name, kind, parentId })),
    offices: offices.filter((o) => allowed.has(o.code)).map(({ code, name, regionId }) => ({ code, name, regionId })),
    officers: s.users.filter((u) => u.active && (STAFF_ROLES as string[]).includes(u.role) && (u.office === null || allowed.has(u.office)))
      .map((u) => ({ id: u.id, name: u.name, office: u.office, post: u.post ?? u.role, role: u.role, suspended: !!u.suspension, reportsTo: u.reportsTo ?? null })),
    categories: Object.entries(CATEGORY).map(([id, label]) => ({ id, label })),
    services: SERVICES.map((x) => ({ slug: x.slug, name: serviceName(x, "en"), category: x.category })),
    facts, events,
    complaints: s.complaints.flatMap((c) => {
      const a = appOffice.get(c.applicationNo);
      return a && allowed.has(a.office) ? [{ office: a.office, category: categoryOf(a.service), officer: c.officerId, status: c.status }] : [];
    }),
  };
}
