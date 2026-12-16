/**
 * Demo data store. Everything here is synthetic and held in memory, so it
 * resets on restart. Replace with a PostgreSQL adapter (see db/schema.sql).
 */
import { serviceBySlug } from "../domain/reference.ts";
import { cleanAnswers, requirements, type VehicleRecord } from "../domain/requirements.ts";
import type { PerformanceCase } from "../domain/performance.ts";
import { RuleError, type Application, type Complaint, type Profile, type Role, type User } from "../domain/types.ts";

export const DEMO_OFFICE = "TN01";

export interface Vacancy {
  id: string; role: Role; office: string; openedAt: string; caseId: string;
  filledBy: string | null;
}

export interface Store {
  users: User[];
  /** Synthetic stand-in for the national vehicle register. */
  vehicles: VehicleRecord[];
  applications: Application[];
  complaints: Complaint[];
  cases: PerformanceCase[];
  vacancies: Vacancy[];
}

const user = (id: string, name: string, role: Role, office: string | null = DEMO_OFFICE): User =>
  ({ id, name, role, office, active: true });

const contact = (mobile: string, mail: string, address: string): Profile => ({
  mobile: mobile.replace(/\s/g, ""), email: `${mail}@demo.invalid`, address,
  alerts: { sms: true, email: false }, sessionsValidAfter: 0,
});

export function seed(now = new Date()): Store {
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const users = [
    { ...user("citizen1", "Demo Citizen", "citizen", null), profile: contact("90000 00001", "citizen1", "12 Sample Street, Chennai 600001") },
    { ...user("citizen2", "Demo Buyer", "citizen", null), profile: contact("90000 00002", "buyer", "34 Example Road, Chennai 600002") },
    user("financier1", "Demo Bank (lender)", "financier", null),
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
    regNo, description, ownerId: "citizen1", use: "private", fuel: "petrol",
    registrationUntil: ago(-400), insuranceUntil: ago(-200), pucUntil: ago(-90), fitnessUntil: null,
    taxUntil: ago(-400), financierId: null, ...over,
  });

  return {
    users,
    vehicles: [
      vehicle("TN01AB1234", "Petrol car with a bank loan", { financierId: "financier1" }),
      vehicle("TN01EV2025", "Electric scooter", { fuel: "electric", pucUntil: null }),
      vehicle("TN01TR5678", "Diesel goods vehicle", { use: "transport", fuel: "diesel", fitnessUntil: ago(-300) }),
      vehicle("TN01CD4321", "Petrol motorcycle, PUC expired", { pucUntil: ago(10) }),
      vehicle("TN01DL7777", "Dealer's CNG car", { ownerId: "dealer1", fuel: "cng" }),
    ],
    applications: [
      app(1, "change-of-address"),
      app(2, "transfer-of-ownership", { stageStartedAt: ago(6), submittedAt: ago(6) }),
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

const holder = globalThis as unknown as { __vahanStore2?: Store };
export const db = (): Store => (holder.__vahanStore2 ??= seed());

export const findUser = (id: string | null | undefined) => db().users.find((u) => u.id === id && u.active);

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
  const checks = requirements(service, record, cleanAnswers(service, answers)).map((c) => {
    if (c.status === "blocked") throw new RuleError(`${c.label}: ${c.detail}`);
    if (c.status !== "upload") return c;
    const reference = references[c.key]?.trim().slice(0, 60);
    if (!reference) throw new RuleError(`${c.label} is required.`);
    return { ...c, detail: `Given: ${reference}` };
  });
  const consents: Application["consents"] = checks
    .filter((c) => c.status === "consent")
    .map((c) => ({ party: c.party!, userId: c.party === "buyer" ? "citizen2" : record.financierId ?? "financier1", givenAt: null }));
  if (store.applications.length >= 5000) throw new RuleError("Demo capacity reached. Restart to reset.");
  const at = new Date().toISOString();
  const created: Application = {
    no: `DEMO-${String(store.applications.length + 1000).padStart(6, "0")}`,
    service, applicantId: actor.id, vehicle, office: DEMO_OFFICE, status: "in_progress",
    stageIndex: 0, assigneeId: null, stageStartedAt: at, submittedAt: at, note: null, outage: null,
    history: [], checks, consents, version: 1,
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
