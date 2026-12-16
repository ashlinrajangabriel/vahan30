/**
 * Demo data store. Everything here is synthetic and held in memory, so it
 * resets on restart. Replace with a PostgreSQL adapter (see db/schema.sql).
 */
import { duesChecks, nextQuarter, taxStatus, type Challan, type Receipt, type TollDue } from "../domain/dues.ts";
import { createHash, randomUUID } from "node:crypto";
import { checkFile, isFileItem, safeName, sizeText, type StoredDocument } from "../domain/documents.ts";
import { licenceChecks, type LicenceRecord } from "../domain/licence.ts";
import { availability, canEnterNow, capFor, isResident, passCheck, ROUTES, routeById, type CapChange, type DailyCap, type TravelPass } from "../domain/passes.ts";
import { newVehicleChecks, reRegistrationChecks, type NewVehicle, type OtherStateVehicle } from "../domain/registration.ts";
import { serviceBySlug } from "../domain/reference.ts";
import { cleanAnswers, requirements, type AadhaarRecord, type Applicant, type Check, type VehicleRecord } from "../domain/requirements.ts";
import type { PerformanceCase } from "../domain/performance.ts";
import { advanceDiscipline, issueMemo, onDuty, PENALTY_LABEL, reviewSuspension, SEPARATING, separationDue, suspend,
  type DisciplineCase, type DisciplineEvent, type Severity } from "../domain/discipline.ts";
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
  vacancies: Vacancy[];
}

const user = (id: string, name: string, role: Role, office: string | null = DEMO_OFFICE): User =>
  ({ id, name, role, office, active: true });

const contact = (mobile: string, mail: string, address: string, over: Partial<Profile> = {}): Profile => ({
  mobile: mobile.replace(/\s/g, ""), email: `${mail}@demo.invalid`, address,
  alerts: { sms: true, email: false }, sessionsValidAfter: 0,
  identity: "aadhaar", visaUntil: null, nationality: null, ...over,
});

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
        status: "approved", submittedAt: ago(21), stageStartedAt: ago(20),
        history: [{ role: "clerk", action: "forward", actorId, startedAt: ago(20), endedAt: ago(15), breached: i < breaches, excused: false }],
      }),
    );

  const vehicle = (regNo: string, description: string, over: Partial<VehicleRecord> = {}): VehicleRecord => ({
    regNo, description, ownerId: "citizen1", ownerName: "Demo Citizen", fatherName: "Demo Parent",
    address: "12 Sample Street, Chennai 600001", use: "private", fuel: "petrol",
    registrationUntil: ago(-400), insuranceUntil: ago(-200), pucUntil: ago(-90), fitnessUntil: null,
    taxUntil: ago(-400), financierId: null, rentalLicence: null, ...over,
  });

  return {
    users,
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
    ],
    complaints: [
      { id: "C1", officerId: "clerk2", applicationNo: "DEMO-000200", raisedBy: "citizen1",
        text: "Asked to visit the office although the service is online.", status: "open", decidedBy: null, finding: null },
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
    discipline: [{
      id: "M1", officerId: "clerk2", severity: "minor", issuedBy: "approver1", issuedAt: ago(3), replyDue: ago(-12),
      charge: "Asked an applicant to visit the office although the service is online (sample).",
      step: "memo_issued", penalty: null, decidedBy: null, decidedAt: null,
      log: [{ at: ago(3), by: "approver1", what: "Memo (minor) issued", note: "Asked an applicant to visit the office although the service is online (sample)." }],
    }],
  };
}

// The store lives on globalThis so it survives hot reloads in development. Its
// shape is fingerprinted, so a reload that adds new data rebuilds it instead of
// serving an old object that lacks the new fields.
const SHAPE = Object.keys(seed()).sort().join(",");
const holder = globalThis as unknown as { __vahanStore?: Store; __vahanShape?: string };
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
    service, applicantId: actor.id, vehicle, office: DEMO_OFFICE, status: "in_progress",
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
