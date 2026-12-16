/**
 * Demo data store. Everything here is synthetic and held in memory, so it
 * resets on restart. Replace with a PostgreSQL adapter (see db/schema.sql).
 */
import { serviceBySlug } from "../domain/reference.ts";
import { cleanAnswers, requirements, type AadhaarRecord, type Applicant, type VehicleRecord } from "../domain/requirements.ts";
import type { PerformanceCase } from "../domain/performance.ts";
import { RuleError, type Application, type Complaint, type Profile, type Role, type User } from "../domain/types.ts";

export const DEMO_OFFICE = "TN01";

export interface Vacancy {
  id: string; role: Role; office: string; openedAt: string; caseId: string;
  filledBy: string | null;
}

export interface Store {
  users: User[];
  /** Synthetic stand-in for Aadhaar e-KYC, by user id. */
  aadhaar: Record<string, AadhaarRecord>;
  /** Synthetic stand-in for the national vehicle register. */
  vehicles: VehicleRecord[];
  applications: Application[];
  complaints: Complaint[];
  cases: PerformanceCase[];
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
  ];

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
    vehicles: [
      // The certificate misspells the owner's name and has an old address, so corrections can be tried.
      vehicle("TN01AB1234", "Petrol car with a bank loan", { financierId: "financier1", ownerName: "Demo Citisen", address: "8 Old Street, Chennai 600005" }),
      vehicle("TN01EV2025", "Electric scooter", { fuel: "electric", pucUntil: null }),
      vehicle("TN01TR5678", "Diesel goods vehicle", { use: "transport", fuel: "diesel", fitnessUntil: ago(-300) }),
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
  };
}

const holder = globalThis as unknown as { __vahanStore5?: Store };
export const db = (): Store => (holder.__vahanStore5 ??= seed());

export const findUser = (id: string | null | undefined) => db().users.find((u) => u.id === id && u.active);

/** What the systems hold about an applicant: Aadhaar if any, and the identity route. */
export function applicantFacts(person: User): Applicant {
  return {
    kind: person.profile?.identity ?? "aadhaar",
    aadhaar: db().aadhaar[person.id] ?? null,
    visaUntil: person.profile?.visaUntil ?? null,
  };
}

export function submitApplication(
  actor: User,
  service: string,
  vehicle: string,
  answers: Record<string, string | undefined> = {},
  references: Record<string, string | undefined> = {},
): Application {
  if (actor.role !== "citizen" && actor.role !== "dealer") throw new RuleError("Only applicants can apply.");
  if (!serviceBySlug(service)) throw new RuleError("Unknown service.");
  const store = db();
  const open = store.applications.find(
    (a) => a.vehicle === vehicle && a.service === service && (a.status === "in_progress" || a.status === "with_applicant"),
  );
  // Repeat submissions return the existing file, so retries are safe.
  if (open) {
    if (open.applicantId !== actor.id) throw new RuleError("A request for this vehicle is already open.");
    return open;
  }
  const record = store.vehicles.find((v) => v.regNo === vehicle && v.ownerId === actor.id);
  if (!record) throw new RuleError("This vehicle is not registered in your name.");
  const applicant = applicantFacts(actor);
  const chosen = cleanAnswers(service, answers, applicant);
  const request: Record<string, string> = { ...chosen };
  const checks = requirements(service, record, chosen, applicant).map((c) => {
    if (c.status === "blocked") throw new RuleError(`${c.label}: ${c.detail}`);
    if (c.value) request[c.key] = c.value;
    if (c.status !== "upload") return c;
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
    buyerId = buyer.id;
  }
  const consents: Application["consents"] = checks
    .filter((c) => c.status === "consent")
    .map((c) => ({ party: c.party!, userId: c.party === "buyer" ? buyerId! : record.financierId ?? "financier1", givenAt: null }));
  if (store.applications.length >= 5000) throw new RuleError("Demo capacity reached. Restart to reset.");
  const at = new Date().toISOString();
  const created: Application = {
    no: `DEMO-${String(store.applications.length + 1000).padStart(6, "0")}`,
    service, applicantId: actor.id, vehicle, office: DEMO_OFFICE, status: "in_progress",
    stageIndex: 0, assigneeId: null, stageStartedAt: at, submittedAt: at, note: null, outage: null,
    history: [], checks, request, escalations: [], consents, version: 1,
  };
  store.applications.push(created);
  return created;
}

export function saveApplication(next: Application): void {
  const store = db();
  store.applications[store.applications.findIndex((a) => a.no === next.no)] = next;
  if (next.status !== "approved") return;
  // Approval changes the register, so the next request starts from the new facts.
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
  officer.active = false;
  store.applications = store.applications.map((a) => (a.assigneeId === officer.id ? { ...a, assigneeId: null } : a));
  store.vacancies.push({
    id: `V${store.vacancies.length + 1}`,
    role: officer.role,
    office: officer.office,
    openedAt: new Date().toISOString(),
    caseId,
    filledBy: null,
  });
}

export function fillVacancy(vacancyId: string): User {
  const store = db();
  const vacancy = store.vacancies.find((v) => v.id === vacancyId && !v.filledBy);
  if (!vacancy) throw new RuleError("Vacancy is not open.");
  const n = store.users.filter((u) => u.id.startsWith("hire")).length + 1;
  const hired = user(`hire${n}`, `Demo New Hire ${n}`, vacancy.role, vacancy.office);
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
