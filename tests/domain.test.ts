import { readdirSync, readFileSync } from "node:fs";
import { isTranslated } from "../src/lib/i18n/index.ts";
import { canView } from "../src/lib/domain/documents.ts";
import { chainOf, disciplineEvents, onDuty, teamOf } from "../src/lib/domain/discipline.ts";
import { toCsv } from "../src/lib/domain/reports.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_OFFICE, decide, propose, withdrawProposal, disciplineStep, enforceSeparation, memo, reviewSuspended, suspendOfficer, returnedDocument, storeDocument, viewedItems, applicantFacts, contestChallan, db, issuePass, passesLeft, payDue, recordCheckpost, saveApplication, seed, setPassCap, submitApplication, todayIST } from "../src/lib/data/store.ts";
import { availability, passCheck, passState, routeById, slotOf } from "../src/lib/domain/passes.ts";
import { taxStatus } from "../src/lib/domain/dues.ts";
import { cleanAnswers, questionsFor, requirements } from "../src/lib/domain/requirements.ts";
import { canDrive, checkRental, statePolicy } from "../src/lib/domain/visitor.ts";
import * as licenceRules from "../src/lib/domain/licence.ts";
import { canRespond, escalate, escalationBlock, levelOf, respond } from "../src/lib/domain/escalation.ts";
import { advanceCase, assess, type PerformanceCase } from "../src/lib/domain/performance.ts";
import { normaliseVehicle, officesByState, SERVICES, STATES } from "../src/lib/domain/reference.ts";
import { addWorkingDays, slaState } from "../src/lib/domain/sla.ts";
import { canAct, claim, markOutage, respondConsent, timeline, transition, withdraw } from "../src/lib/domain/workflow.ts";

const at = (s: string) => new Date(s);
const PDF = new TextEncoder().encode("%PDF-1.4\n%sample\n");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const kycOf = (a: { name: string; careOf: string | null; address: string }) => ({ kind: "aadhaar" as const, aadhaar: a, visaUntil: null });
const store = seed();
const user = (id: string) => store.users.find((u) => u.id === id)!;

test("working days skip Sunday", () => {
  // Saturday noon + 1 working day = Monday noon
  assert.equal(addWorkingDays(at("2026-12-12T06:30:00Z"), 1).toISOString(), "2026-12-14T06:30:00.000Z");
});

test("SLA moves from on track to at risk to breached", () => {
  const start = at("2026-12-14T00:00:00Z");
  assert.equal(slaState(start, 4, at("2026-12-15T00:00:00Z")), "onTrack");
  assert.equal(slaState(start, 4, at("2026-12-17T12:00:00Z")), "atRisk");
  assert.equal(slaState(start, 4, at("2026-12-19T00:00:00Z")), "breached");
});

test("workflow enforces role, maker-checker, version and reasons", () => {
  const app = store.applications[0]!;
  const service = SERVICES.find((s) => s.slug === app.service)!;
  assert.equal(canAct(app, service, user("approver1")), false);
  assert.throws(() => transition(app, service, user("clerk1"), { action: "reject", expectedVersion: 1 }), /reason/);
  assert.throws(() => transition(app, service, user("clerk1"), { action: "forward", expectedVersion: 9 }), /changed/);

  const next = transition(app, service, user("clerk1"), { action: "forward", expectedVersion: 1 });
  assert.equal(next.stageIndex, 1);
  assert.equal(canAct(next, service, { ...user("clerk1"), role: "approver" }), false);
  const done = transition(next, service, user("approver1"), { action: "forward", expectedVersion: 2 });
  assert.equal(done.status, "approved");
});

test("a returned file goes back to the applicant", () => {
  const app = store.applications[0]!;
  const service = SERVICES.find((s) => s.slug === app.service)!;
  const back = transition(app, service, user("clerk1"), { action: "return", note: "Address proof unclear", expectedVersion: 1 });
  assert.equal(back.status, "with_applicant");
  assert.equal(canAct(back, service, user("clerk1")), false);
  assert.throws(() => transition(back, service, user("citizen1"), { action: "resubmit", expectedVersion: 2 }), /corrected/);
  const again = transition(back, service, user("citizen1"), { action: "resubmit", note: "New proof", expectedVersion: 2 });
  assert.equal(again.status, "in_progress");
  assert.deepEqual(again.history.map((h) => h.action), ["return", "resubmit"]);
});

test("performance signal ignores excused stages and open complaints", () => {
  assert.equal(assess("clerk1", store.applications, store.complaints).signal, "none");
  const late = assess("clerk2", store.applications, store.complaints);
  assert.equal(late.signal, "review");
  assert.equal(late.confirmed, 0);
  const excused = store.applications.map((a) => ({ ...a, history: a.history.map((h) => ({ ...h, excused: true })) }));
  assert.equal(assess("clerk2", excused, []).signal, "none");
});

test("separation needs due process and a completed appeal period", () => {
  let c: PerformanceCase = { id: "P1", officerId: "clerk2", step: "review", openedBy: "hr1", orderedAt: null, log: [] };
  assert.throws(() => advanceCase(c, user("admin1"), "order_separation", "x"), /Not allowed/);
  c = advanceCase(c, user("hr1"), "start_plan", "Late files");
  c = advanceCase(c, user("rto1"), "plan_not_met", "No improvement");
  c = advanceCase(c, user("hr1"), "record_reply", "Reply filed");
  c = advanceCase(c, user("hr1"), "record_hearing", "Heard");
  const ordered = at("2027-01-01T00:00:00Z");
  c = advanceCase(c, user("admin1"), "order_separation", "Recorded order", ordered);
  assert.throws(() => advanceCase(c, user("admin1"), "offboard", "x", at("2027-01-10T00:00:00Z")), /appeal/);
  assert.equal(advanceCase(c, user("admin1"), "offboard", "Appeal period over", at("2027-02-05T00:00:00Z")).step, "offboarded");
});

test("reference data is consistent", () => {
  assert.equal(STATES.length, 36);
  for (const state of STATES) assert.equal(officesByState(state.code)!.length, state.offices);
  assert.equal(new Set(SERVICES.map((s) => s.slug)).size, SERVICES.length);
  assert.equal(normaliseVehicle("tn 01 ab 1234"), "TN01AB1234");
  assert.equal(normaliseVehicle("<script>"), null);
});

test("a recorded outage excuses the stage once", () => {
  const app = store.applications[1]!;
  const service = SERVICES.find((s) => s.slug === app.service)!;
  assert.throws(() => markOutage(app, user("clerk1"), "down", 1), /registering authority/);
  const marked = markOutage(app, user("rto1"), "Identity service down", 1);
  const next = transition(marked, service, user("clerk1"), { action: "forward", expectedVersion: 2 });
  assert.equal(next.history[0]!.excused, true);
  assert.equal(next.outage, null);
});

test("an officer may only file a reply on their own case", () => {
  const c: PerformanceCase = { id: "P9", officerId: "clerk2", step: "show_cause", openedBy: "hr1", orderedAt: null, log: [] };
  assert.equal(advanceCase(c, user("clerk2"), "record_reply", "My reply").step, "reply_received");
  assert.throws(() => advanceCase({ ...c, step: "review" }, user("clerk2"), "dismiss", "x"), /Not allowed/);
});

test("only what the register cannot supply is asked for", () => {
  const vehicle = (no: string) => store.vehicles.find((v) => v.regNo === no)!;
  const status = (service: string, no: string, answers = {}) =>
    Object.fromEntries(requirements(service, vehicle(no), answers).map((c) => [c.key, c.status]));

  const lost = status("duplicate-rc", "TN01AB1234", { reason: "lost" });
  assert.equal(lost.police, "upload");
  assert.equal(lost.lender, "consent");
  assert.equal(lost.insurance, "on_record");
  assert.equal(status("duplicate-rc", "TN01AB1234", { reason: "damaged" }).police, "not_needed");

  const electric = status("transfer-of-ownership", "TN01EV2025");
  assert.equal(electric.puc, "not_needed");
  assert.equal(electric.fitness, "not_needed");
  assert.equal(electric.lender, "not_needed");
  assert.equal(status("transfer-of-ownership", "TN01TR5678").fitness, "on_record");
  assert.equal(status("transfer-of-ownership", "TN01CD4321").puc, "blocked");
  assert.equal(status("renewal-of-registration", "TN01EV2025").inspection, "visit");
});

test("staff wait for the lender and buyer, then the register is updated", () => {
  assert.throws(() => submitApplication(user("citizen2"), "duplicate-rc", "TN01AB1234"), /not registered in your name/);
  assert.throws(() => submitApplication(user("citizen1"), "duplicate-rc", "TN01AB1234", { reason: "lost" }), /upload the document/);

  assert.throws(() => submitApplication(user("citizen1"), "transfer-of-ownership", "TN01AB1234", {}, { buyer_mobile: "9999999999" }), /No registered person/);
  let app = submitApplication(user("citizen1"), "transfer-of-ownership", "TN01AB1234", {}, { buyer_mobile: "+91 90000 00002" });
  assert.equal(app.consents.find((c) => c.party === "buyer")!.userId, "citizen2");
  const service = SERVICES.find((s) => s.slug === app.service)!;
  assert.equal(canAct(app, service, user("clerk1")), false);
  assert.throws(() => respondConsent(app, user("clerk1"), true, app.version), /Nothing is waiting/);
  app = respondConsent(app, user("financier1"), true, app.version);
  assert.equal(canAct(app, service, user("clerk1")), false);
  app = respondConsent(app, user("citizen2"), true, app.version);
  app = transition(app, service, user("clerk1"), { action: "forward", expectedVersion: app.version, verified: ["buyer_mobile"] });
  app = transition(app, service, user("approver1"), { action: "forward", expectedVersion: app.version });
  saveApplication(app);
  assert.equal(db().vehicles.find((v) => v.regNo === "TN01AB1234")!.ownerId, "citizen2");
});

test("the timeline shows done, current and estimated stages", () => {
  const app = store.applications.find((a) => a.service === "renewal-of-registration")!;
  const service = SERVICES.find((s) => s.slug === app.service)!;
  const steps = timeline(app, service);
  assert.deepEqual(steps.map((s) => s.state), ["done", "now", "todo", "todo", "todo"]);
  assert.ok(steps[2]!.at! > steps[1]!.at!);
  const late = timeline({ ...app, stageStartedAt: "2026-01-05T04:00:00Z" }, service, new Date("2026-03-02T04:00:00Z"));
  assert.ok(late.at(-1)!.at! > new Date("2026-03-02T04:00:00Z"), "estimates never fall in the past");
  const done = timeline({ ...app, status: "approved", history: [] }, service);
  assert.ok(done.every((s) => s.state === "done"));
});

test("Aadhaar supplies corrected names and addresses without documents", () => {
  const car = db().vehicles.find((v) => v.regNo === "TN01EV2025")!;
  const kyc = { name: "Demo Citizen", careOf: "S/O Demo Parent Senior", address: "1 New Road, Chennai 600010" };
  const named = (answers: Record<string, string>, k: { name: string; careOf: string | null; address: string } = kyc) => requirements("name-correction", { ...car, ownerName: "Demo Citisen" }, answers, kycOf(k));
  const fixName = named({ field: "name", aadhaar: "yes" });
  assert.equal(fixName[1]!.status, "on_record");
  assert.equal(fixName[1]!.value, "Demo Citizen");
  assert.equal(named({ field: "father", aadhaar: "yes" })[1]!.value, "Demo Parent Senior");
  // No care-of on Aadhaar: the applicant types the name and gives proof.
  assert.deepEqual(named({ field: "father", aadhaar: "yes" }, { ...kyc, careOf: null }).map((c) => c.status), ["on_record", "upload", "upload"]);
  assert.equal(requirements("name-correction", car, { field: "name", aadhaar: "yes" }, kycOf(kyc))[1]!.status, "blocked");

  // AC-DOC-1: a document item needs an uploaded file, checked by its content, before the request can be made.
  const where = { service: "change-of-address", subject: "TN01EV2025", key: "address" };
  assert.throws(() => submitApplication(user("citizen1"), "change-of-address", "TN01EV2025", { aadhaar: "no" }, { new_address: "99 Lake View, Chennai 600020" }), /upload the document/);
  assert.throws(() => storeDocument(user("citizen1"), where, "bill.pdf", new TextEncoder().encode("<script>alert(1)</script>")), /Only PDF/);
  assert.throws(() => storeDocument(user("citizen1"), where, "big.pdf", new Uint8Array(2_000_001).fill(0x25)), /over 2 MB/);
  assert.throws(() => storeDocument(user("clerk1"), where, "bill.pdf", PDF), /Only applicants/);
  const first = storeDocument(user("citizen1"), where, "../../bill <1>.pdf", PDF);
  assert.equal(first.name, "bill _1_.pdf");
  assert.equal(first.type, "application/pdf");
  const app = submitApplication(user("citizen1"), "change-of-address", "TN01EV2025", { aadhaar: "no" }, { new_address: "99 Lake View, Chennai 600020" });
  assert.equal(app.checks.find((c) => c.key === "address")!.doc, first.id);
  assert.equal(first.appNo, app.no);
  // AC-DOC-2: only the applicant and officers at the file's office can open it.
  assert.equal(canView(user("citizen1"), first, app), true);
  assert.equal(canView(user("clerk1"), first, app), true);
  assert.equal(canView(user("citizen2"), first, app), false);
  assert.equal(canView(user("financier1"), first, app), false);
  assert.equal(canView(user("clerk1"), first, { ...app, office: "TN02" }), false);
  const service = SERVICES.find((s) => s.slug === app.service)!;
  // AC-REV-1: the clerk must verify what the applicant supplied.
  assert.throws(() => transition(app, service, user("clerk1"), { action: "forward", expectedVersion: app.version }), /Verify every item/);
  // AC-DOC-3: a document cannot be marked correct by an officer who has not opened it.
  assert.throws(() => transition(app, service, user("clerk1"), { action: "forward", verified: ["new_address", "address"], expectedVersion: app.version }), /Open each document/);
  first.views.push({ by: "clerk1", at: new Date().toISOString() });
  assert.deepEqual(viewedItems(app, user("clerk1")), ["address"]);
  assert.deepEqual(viewedItems(app, user("clerk2")), []);
  // AC-REV-2: a return names the items to correct; the applicant fixes only those.
  assert.throws(() => transition(app, service, user("clerk1"), { action: "return", note: "x", expectedVersion: app.version }), /Pick what/);
  let back = transition(app, service, user("clerk1"), { action: "return", note: "Bill unreadable", items: ["address"], verified: ["new_address"], expectedVersion: app.version });
  saveApplication(back);
  assert.deepEqual(back.returnItems, ["address"]);
  // AC-DOC-4: a returned document item needs a new upload, linked to the same file; other items cannot be uploaded to.
  assert.throws(() => transition(back, service, user("citizen1"), { action: "resubmit", note: "fixed", expectedVersion: back.version }), /Upload a new document/);
  assert.throws(() => storeDocument(user("citizen1"), { ...where, key: "proof", appNo: app.no }, "x.pdf", PDF), /not sent back/);
  assert.throws(() => storeDocument(user("citizen2"), { ...where, appNo: app.no }, "x.pdf", PDF), /not sent back/);
  assert.equal(returnedDocument(back, "address"), undefined);
  const second = storeDocument(user("citizen1"), { ...where, appNo: app.no }, "bill-clear.png", PNG);
  assert.equal(returnedDocument(back, "address")!.id, second.id);
  back = transition(back, service, user("citizen1"), { action: "resubmit", note: "fixed", docs: { address: { id: second.id, label: "bill-clear.png" } }, expectedVersion: back.version });
  assert.equal(back.checks.find((c) => c.key === "address")!.doc, second.id);
  assert.deepEqual(Object.keys(back.verified), ["new_address"]);
  // The clerk's earlier look was at the old file; the new one must be opened too.
  saveApplication(back);
  assert.deepEqual(viewedItems(back, user("clerk1")), []);
  second.views.push({ by: "clerk1", at: new Date().toISOString() });
  let done = transition(back, service, user("clerk1"), { action: "forward", expectedVersion: back.version, verified: ["address"], viewed: viewedItems(back, user("clerk1")) });
  done = transition(done, service, user("approver1"), { action: "forward", expectedVersion: done.version });
  saveApplication(done);
  assert.equal(car.address, "99 Lake View, Chennai 600020");
});

test("a late file can be escalated and climbs until it moves", () => {
  const app = db().applications.find((a) => a.no === "DEMO-000003")!;
  const service = SERVICES.find((s) => s.slug === app.service)!;
  const start = new Date("2026-12-14T04:00:00Z");
  const fresh = { ...app, stageStartedAt: start.toISOString(), escalations: [] };
  assert.match(escalationBlock(fresh, service, user("citizen1"), start)!, /not passed/);
  const late = new Date("2026-12-17T04:00:00Z");
  assert.match(escalationBlock(fresh, service, user("citizen2"), late)!, /applicant/);
  const raised = escalate(fresh, service, user("citizen1"), late);
  const e = raised.escalations[0]!;
  assert.equal(levelOf(e, late).level, 0);
  assert.equal(levelOf(e, new Date("2026-12-21T05:00:00Z")).level, 1);
  assert.equal(levelOf(e, new Date("2027-01-05T05:00:00Z")).level, 2);
  assert.equal(levelOf(e, new Date("2027-01-05T05:00:00Z")).nextAt, null);
  assert.equal(canRespond(raised, user("admin1"), late), false);
  const answered = respond(raised, user("rto1"), "Clerk told to clear today", late);
  assert.equal(answered.escalations[0]!.responses.length, 1);
  const moved = transition(answered, service, user("clerk1"), { action: "forward", expectedVersion: answered.version }, late);
  assert.ok(moved.escalations[0]!.resolvedAt);
});

test("loans, renewals, refusals and no-op requests follow the published criteria", () => {
  const approve = (no: string) => {
    let app = db().applications.find((a) => a.no === no)!;
    const service = SERVICES.find((s) => s.slug === app.service)!;
    for (const id of ["clerk1", "inspector1", "approver1"]) {
      if (app.status === "in_progress" && canAct(app, service, user(id))) {
        const verified = app.checks.filter((c) => c.status === "upload").map((c) => c.key);
        app = transition(app, service, user(id), { action: "forward", expectedVersion: app.version, verified, note: id === "inspector1" ? "Vehicle passed" : undefined });
      }
    }
    saveApplication(app);
    return app;
  };
  const scooter = () => db().vehicles.find((v) => v.regNo === "TN01EV2025")!;

  // AC-TRF-1: the seller cannot name themselves as buyer.
  assert.throws(() => submitApplication(user("citizen1"), "transfer-of-ownership", "TN01EV2025", {}, { buyer_mobile: "9000000001" }), /cannot be the seller/);

  // AC-HYP-1/2: no lender confirmation, no staff action; approval records the loan.
  let loan = submitApplication(user("citizen1"), "add-hypothecation", "TN01EV2025");
  const hyp = SERVICES.find((s) => s.slug === "add-hypothecation")!;
  assert.equal(canAct(loan, hyp, user("clerk1")), false);
  loan = respondConsent(loan, user("financier1"), true, loan.version);
  saveApplication(loan);
  approve(loan.no);
  assert.equal(scooter().financierId, "financier1");
  assert.equal(requirements("add-hypothecation", scooter(), {}).find((c) => c.key === "lender")!.status, "blocked");

  // AC-C3: a refusal closes the request.
  const removal = submitApplication(user("citizen1"), "remove-hypothecation", "TN01EV2025");
  const refused = respondConsent(removal, user("financier1"), false, removal.version);
  assert.equal(refused.status, "rejected");
  assert.match(refused.note!, /lender/);

  // AC-REN-2/3: transport vehicles are sent to fitness; private renewal adds five years.
  assert.equal(requirements("renewal-of-registration", db().vehicles.find((v) => v.regNo === "TN01TR5678")!, {}).find((c) => c.key === "use")!.status, "blocked");
  const before = new Date(scooter().registrationUntil).getFullYear();
  approve(submitApplication(user("citizen1"), "renewal-of-registration", "TN01EV2025").no);
  assert.equal(new Date(scooter().registrationUntil).getFullYear(), before + 5);

  // AC-ADR-2: an address already on the certificate is not a change.
  const same = { name: "Demo Citizen", careOf: null, address: scooter().address };
  assert.equal(requirements("change-of-address", scooter(), { aadhaar: "yes" }, kycOf(same)).find((c) => c.key === "new_address")!.status, "blocked");
});

test("OCI holders and foreign residents are verified from their own records, never asked for Aadhaar", () => {
  const ociCar = db().vehicles.find((v) => v.regNo === "TN01OC3030")!;
  const resident = { kind: "foreign_resident" as const, aadhaar: null, visaUntil: "2027-06-30T00:00:00Z" };
  const now = new Date("2026-12-16T00:00:00Z");

  // No Aadhaar: the Aadhaar question is skipped and the document route is used.
  assert.equal(questionsFor("change-of-address", resident).some((q) => q.name === "aadhaar"), false);
  assert.equal(cleanAnswers("change-of-address", { aadhaar: "yes" }, resident).aadhaar, "no");
  const moved = requirements("change-of-address", ociCar, { aadhaar: "no" }, resident, now);
  assert.equal(moved.find((c) => c.key === "identity")!.status, "on_record");
  assert.match(moved.find((c) => c.key === "address")!.detail, /e-FRRO/);

  // An expired visa stops every request until it is renewed.
  const expired = requirements("duplicate-rc", ociCar, { reason: "lost" }, { ...resident, visaUntil: "2026-12-01T00:00:00Z" }, now);
  assert.equal(expired.find((c) => c.key === "identity")!.status, "blocked");

  // An OCI holder with Aadhaar can still use it; one without gives a passport number.
  const oci = applicantFacts(user("oci1"));
  assert.equal(oci.kind, "oci");
  assert.equal(requirements("name-correction", ociCar, { field: "name", aadhaar: "yes" }, oci, now)[2]!.value, "Demo OCI Holder");
  const noAadhaar = requirements("name-correction", ociCar, { field: "name", aadhaar: "no" }, { ...oci, aadhaar: null }, now);
  assert.match(noAadhaar.find((c) => c.key === "proof")!.detail, /OCI card/);
});

test("visitors can check their licence and a rental vehicle, with state rules applied", () => {
  const now = new Date("2026-12-16T00:00:00Z");
  assert.equal(canDrive("idp", new Date("2026-03-01"), now).ok, true);
  assert.equal(canDrive("idp", new Date("2025-11-01"), now).ok, false);
  assert.equal(canDrive("home", null, now).ok, false);

  const allowed = { selfDriveRental: "allowed" as const, note: "" };
  const car = db().vehicles.find((v) => v.regNo === "TN01RC1111")!;
  assert.equal(checkRental(car, allowed, now).verdict, "ok");
  assert.equal(checkRental(db().vehicles.find((v) => v.regNo === "TN01RC2222")!, allowed, now).verdict, "stop");
  assert.equal(checkRental(db().vehicles.find((v) => v.regNo === "TN01CD4321")!, allowed, now).verdict, "stop");
  assert.equal(checkRental(undefined, allowed, now).verdict, "stop");
  // A state can switch self-drive rental off, or leave it unconfirmed.
  assert.equal(checkRental(car, { selfDriveRental: "not_allowed", note: "" }, now).verdict, "stop");
  assert.equal(checkRental(car, statePolicy("KL"), now).verdict, "warn");
  assert.equal(statePolicy("TN").selfDriveRental, "allowed");
});

test("officers take files; applicants can withdraw; personas apply only for their own services", () => {
  const app = db().applications.find((a) => a.no === "DEMO-000001")!;
  const service = SERVICES.find((s) => s.slug === app.service)!;
  const taken = claim(app, service, user("clerk1"));
  assert.equal(taken.assigneeId, "clerk1");
  assert.equal(canAct(taken, service, user("clerk2")), false, "AC-REV-3: a taken file is worked only by its officer");
  assert.throws(() => claim(taken, service, user("clerk2")), /Another officer/);
  assert.throws(() => withdraw(taken, user("citizen2"), taken.version), /Only the applicant/);
  assert.equal(withdraw(taken, user(app.applicantId), taken.version).status, "withdrawn");
  assert.throws(() => submitApplication(user("citizen1"), "new-registration", "MA1SAMPLE0000001"), /not open to you/);
  assert.throws(() => submitApplication(user("dealer1"), "learner-licence", "NEW-DEALER1"), /not open to you/);
});

test("new, temporary and other-state registration assign numbers on approval", () => {
  const run = (app: ReturnType<typeof submitApplication>) => {
    const service = SERVICES.find((s) => s.slug === app.service)!;
    for (const c of app.consents) app = respondConsent(app, user(c.userId), true, app.version);
    for (const id of ["clerk1", "inspector1", "approver1"]) {
      if (app.status === "in_progress" && canAct(app, service, user(id))) {
        app = transition(app, service, user(id), { action: "forward", expectedVersion: app.version,
          verified: app.checks.filter((c) => c.status === "upload").map((c) => c.key), note: id === "inspector1" ? "Numbers match" : undefined });
      }
    }
    saveApplication(app);
    return app;
  };
  // AC-NEW-1: no invoice, no registration.
  assert.throws(() => submitApplication(user("dealer1"), "new-registration", "MA1SAMPLE0000003", {}, { buyer_mobile: "9000000002" }), /invoice/);
  run(submitApplication(user("dealer1"), "temporary-registration", "MA1SAMPLE0000002", { why: "other_state" }, { buyer_mobile: "9000000002" }));
  assert.match(db().stock.find((v) => v.chassis === "MA1SAMPLE0000002")!.tempRegNo!, /^TN01T/);
  run(submitApplication(user("dealer1"), "new-registration", "MA1SAMPLE0000001", {}, { buyer_mobile: "9000000002" }));
  const fresh = db().vehicles.find((v) => v.description === "Sample hatchback, petrol")!;
  assert.equal(fresh.ownerId, "citizen2");
  assert.ok(!db().stock.some((v) => v.chassis === "MA1SAMPLE0000001"));
  // AC-RR-1: re-registration needs the other state's NOC; with it the vehicle gets a local number.
  assert.throws(() => submitApplication(user("oci1"), "re-registration", "MH12PQ8888", { aadhaar: "yes" }), /No-objection/);
  run(submitApplication(user("citizen1"), "re-registration", "KA01MN5555", { aadhaar: "yes" }));
  assert.ok(db().vehicles.some((v) => v.ownerId === "citizen1" && v.description === "Sample sedan, diesel" && v.regNo.startsWith("TN01RR")));
});

test("licence services follow the waiting period, age and Aadhaar rules", () => {
  // AC-DL-1: the driving test opens 30 days after the learner's licence.
  const lic = db().licences.find((l) => l.holderId === "citizen2")!;
  const early = { ...lic, issuedAt: new Date(Date.now() - 10 * 86_400_000).toISOString() };
  const svc = SERVICES.find((s) => s.slug === "driving-test")!;
  assert.ok(svc);
  const { licenceChecks } = licenceRules;
  assert.equal(licenceChecks("driving-test", [early], { school: "no" }, applicantFacts(user("citizen2")))[0]!.status, "blocked");
  assert.equal(licenceChecks("driving-test", [lic], { school: "yes" }, applicantFacts(user("citizen2"))).find((c) => c.key === "test")!.status, "not_needed");
  // AC-DL-2: without Aadhaar the rules test is at the office.
  assert.equal(licenceChecks("learner-licence", [], { class: "LMV", aadhaar: "no" }, applicantFacts(user("foreign1"))).find((c) => c.key === "test")!.status, "visit");
  // AC-DL-3: medical certificate only from 40.
  const oci = db().licences.filter((l) => l.holderId === "oci1");
  assert.equal(licenceChecks("dl-renewal", oci, { over40: "yes" }, applicantFacts(user("oci1"))).find((c) => c.key === "medical")!.status, "upload");
  assert.equal(licenceChecks("dl-renewal", oci, { over40: "no" }, applicantFacts(user("oci1"))).find((c) => c.key === "medical")!.status, "not_needed");
  // AC-INT-9: a buyer whose visa has expired cannot be named.
  const buyer = db().users.find((u) => u.id === "foreign1")!;
  const visa = buyer.profile!.visaUntil;
  buyer.profile!.visaUntil = "2020-01-01T00:00:00Z";
  assert.throws(() => submitApplication(user("oci1"), "transfer-of-ownership", "TN01OC3030", {}, { buyer_mobile: buyer.profile!.mobile }), /visa/);
  buyer.profile!.visaUntil = visa;
});

test("challans and tolls block transfers until paid; quarterly tax can be paid online", () => {
  const dealer = db().users.find((u) => u.id === "dealer1")!;
  // AC-DUE-1: unpaid challans stop a transfer; paying them clears the block.
  assert.throws(() => submitApplication(dealer, "transfer-of-ownership", "TN01DL7777", {}, { buyer_mobile: "9000000002" }), /challan/i);
  for (const no of ["TN-CH-0001", "TN-CH-0002"]) payDue(dealer, "challan", "TN01DL7777", no);
  const app = submitApplication(dealer, "transfer-of-ownership", "TN01DL7777", {}, { buyer_mobile: "9000000002" });
  assert.equal(app.checks.find((c) => c.key === "challans")!.status, "on_record");
  // AC-DUE-2: a court challan cannot be paid online.
  assert.throws(() => payDue(db().users.find((u) => u.id === "citizen1")!, "challan", "TN01CD4321", "TN-CH-0003"), /court/);
  // AC-DUE-3: only the owner can pay, and quarterly tax moves on by three months.
  const owner = db().users.find((u) => u.id === "citizen1")!;
  assert.throws(() => payDue(dealer, "tax", "TN01TR5678", "q"), /not registered in your name/);
  const truck = db().vehicles.find((v) => v.regNo === "TN01TR5678")!;
  assert.equal(taxStatus(truck).due, true);
  const before = Date.parse(truck.taxUntil);
  const receipt = payDue(owner, "tax", "TN01TR5678", "q");
  assert.equal(receipt.amount, 3000);
  assert.ok(Date.parse(truck.taxUntil) > before + 80 * 86_400_000);
  assert.throws(() => payDue(owner, "tax", "TN01TR5678", "q"), /No tax is due/);
  // AC-DUE-4: toll dues block an NOC until paid.
  assert.throws(() => submitApplication(owner, "no-objection-certificate", "TN01TR5678", { to_state: "KA" }), /Toll/);
  payDue(owner, "toll", "TN01TR5678", "TOLL-0001");
  assert.ok(submitApplication(owner, "no-objection-certificate", "TN01TR5678", { to_state: "KA" }).no);
});

test("forest and hill route passes follow the time window, exemptions and the register", () => {
  const forest = routeById("valparai-athirappilly")!;
  const car = db().vehicles.find((v) => v.regNo === "TN01EV2025")!;
  const date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  // AC-PASS-1: entry must leave the two hours before closing.
  assert.equal(passCheck(forest, car, date, "09:00").verdict, "ok");
  assert.equal(passCheck(forest, car, date, "16:30").verdict, "stop");
  // AC-PASS-2: lapsed insurance or PUC on the travel date stops the pass.
  assert.equal(passCheck(forest, db().vehicles.find((v) => v.regNo === "TN01CD4321"), date, "09:00").verdict, "stop");
  // AC-PASS-3: exempt registrations and no-pass routes need no pass.
  assert.equal(passCheck(routeById("nilgiris")!, { ...car, regNo: "TN43AA0001" }, date, "09:00").verdict, "exempt");
  assert.equal(passCheck(routeById("bandipur-mudumalai")!, car, date, "22:00").verdict, "stop");
  // AC-PASS-4: a pass is issued for your own vehicle or a licensed rental, once per day.
  const citizen = db().users.find((u) => u.id === "citizen1")!;
  const pass = issuePass(citizen, "valparai-athirappilly", "TN01EV2025", date, "09:00");
  assert.equal(issuePass(citizen, "valparai-athirappilly", "TN01EV2025", date, "09:00").no, pass.no);
  assert.ok(issuePass(db().users.find((u) => u.id === "foreign1")!, "valparai-athirappilly", "TN01RC1111", date, "08:00").no);
  assert.throws(() => issuePass(citizen, "valparai-athirappilly", "TN01OC3030", date, "09:00"), /own vehicle/);
});

test("the state administrator sets daily pass limits; issue stops when a day is full", () => {
  const admin = db().users.find((u) => u.id === "admin1")!;
  const citizen = db().users.find((u) => u.id === "citizen1")!;
  const date = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  // AC-PASS-5: only the state administrator, with a reason, within bounds.
  assert.throws(() => setPassCap(db().users.find((u) => u.id === "rto1")!, "nilgiris", { weekday: 1, weekend: 1, perSlot: null, residentReserve: 0 }, "x"), /state administrator/);
  assert.throws(() => setPassCap(admin, "nilgiris", { weekday: -1, weekend: 1, perSlot: null, residentReserve: 0 }, "x"), /whole numbers/);
  assert.throws(() => setPassCap(admin, "nilgiris", { weekday: 1, weekend: 1, perSlot: null, residentReserve: 0 }, " "), /reason/);
  setPassCap(admin, "nilgiris", { weekday: 1, weekend: 1, perSlot: null, residentReserve: 0 }, "Landslide on the ghat road");
  assert.equal(db().capLog.at(-1)!.reason, "Landslide on the ghat road");
  assert.equal(passesLeft("nilgiris", date), 1);
  // AC-PASS-6: once the day is full, no more passes; blank means no limit.
  issuePass(citizen, "nilgiris", "TN01EV2025", date, "10:00");
  assert.equal(passesLeft("nilgiris", date), 0);
  assert.throws(() => issuePass(db().users.find((u) => u.id === "foreign1")!, "nilgiris", "TN01RC1111", date, "10:00"), /All passes/);
  setPassCap(admin, "nilgiris", { weekday: null, weekend: null, perSlot: null, residentReserve: 0 }, "Season over");
  assert.equal(passesLeft("nilgiris", date), null);
});

test("slot limits, residents' reserve and checkpost records", () => {
  const forest = routeById("valparai-athirappilly")!;
  const admin = db().users.find((u) => u.id === "admin1")!;
  const date = new Date(Date.now() + 6 * 86_400_000).toISOString().slice(0, 10);
  assert.equal(slotOf(forest, "07:30"), "06:00–08:00");
  // AC-PASS-7: slot limits apply only to routes with slots; the reserve needs resident areas and cannot exceed the day.
  assert.throws(() => setPassCap(admin, "nilgiris", { weekday: 10, weekend: 10, perSlot: 1, residentReserve: 0 }, "x"), /no entry slots/);
  assert.throws(() => setPassCap(admin, "nilgiris", { weekday: 10, weekend: 10, perSlot: null, residentReserve: 2 }, "x"), /resident areas/);
  assert.throws(() => setPassCap(admin, "valparai-athirappilly", { weekday: 2, weekend: 2, perSlot: 1, residentReserve: 3 }, "x"), /exceed/);
  setPassCap(admin, "valparai-athirappilly", { weekday: 2, weekend: 2, perSlot: 1, residentReserve: 1 }, "Elephant movement");
  const limits = db().passCaps["valparai-athirappilly"]!;
  const p = (regNo: string, entry: string, resident: boolean) => ({ no: regNo, route: forest.id, regNo, holderId: "x", date, entry, issuedAt: "", resident, enteredAt: null, exitedAt: null, checkedBy: null });
  // One visitor in the 06:00 slot: that slot is full, and with one kept for residents the visitors' share is used.
  const issued = [p("TN01AA0001", "06:30", false)];
  assert.deepEqual(availability(forest, limits, issued, date, "07:00", false), { left: 0, bound: "visitors" });
  assert.deepEqual(availability(forest, limits, issued, date, "07:00", true), { left: 0, bound: "slot" });
  // AC-PASS-8: a resident can still get the reserved pass in another slot.
  assert.deepEqual(availability(forest, limits, issued, date, "09:00", true), { left: 1, bound: "day" });
  setPassCap(admin, "valparai-athirappilly", { weekday: null, weekend: null, perSlot: null, residentReserve: 0 }, "Back to normal");

  // AC-CHK-1: only checkpost staff record entry and exit, on the pass's own date, in order.
  const citizen = db().users.find((u) => u.id === "citizen1")!;
  const guard = db().users.find((u) => u.id === "checkpost1")!;
  const pass = issuePass(citizen, forest.id, "TN01EV2025", todayIST(), "08:00");
  const at = (hhmm: string) => new Date(`${todayIST()}T${hhmm}:00+05:30`);
  assert.throws(() => recordCheckpost(citizen, pass.no, "enter", at("09:00")), /checkpost officers/);
  assert.throws(() => recordCheckpost(guard, pass.no, "exit", at("09:00")), /entry first/);
  // AC-CHK-3: no entry once there is not enough time to get through before closing.
  assert.throws(() => recordCheckpost(guard, pass.no, "enter", at("16:30")), /closed for entry/);
  recordCheckpost(guard, pass.no, "enter", at("09:00"));
  assert.ok(["inside", "overstayed"].includes(passState(forest, pass)), "inside until the time allowed runs out");
  // AC-CHK-2: a vehicle still inside after the time allowed is flagged.
  assert.equal(passState(forest, { ...pass, enteredAt: new Date(Date.now() - 3 * 3_600_000).toISOString() }), "overstayed");
  recordCheckpost(guard, pass.no, "exit", at("10:30"));
  assert.equal(passState(forest, pass), "exited");
  assert.throws(() => recordCheckpost(guard, pass.no, "exit", at("10:40")), /already/);
  // Out after more than two hours counts as an overstay.
  assert.equal(passState(forest, { ...pass, exitedAt: at("11:30").toISOString() }), "overstayed");
});

test("late tax carries a penalty; contested challans go to court and still block", () => {
  const truck = { ...db().vehicles.find((v) => v.regNo === "TN01TR5678")!, taxUntil: new Date(Date.now() - 45 * 86_400_000).toISOString() };
  // AC-DUE-5: two months or part late at 10% a month on ₹3000.
  assert.equal(taxStatus(truck).penalty, 600);
  assert.equal(taxStatus({ ...truck, taxUntil: "2020-01-01T00:00:00Z" }).penalty, 3000, "capped at the tax");
  // AC-DUE-6: contesting needs grounds, sends it to court, and the transfer stays blocked.
  const owner = db().users.find((u) => u.id === "citizen1")!;
  db().challans.push({ no: "TN-CH-0099", regNo: "TN01EV2025", offence: "Sample", amount: 500, issuedAt: new Date().toISOString(), status: "pending" });
  assert.throws(() => contestChallan(owner, "TN01EV2025", "TN-CH-0099", " "), /why/);
  contestChallan(owner, "TN01EV2025", "TN-CH-0099", "I was not driving; vehicle was parked");
  assert.equal(db().challans.find((c) => c.no === "TN-CH-0099")!.status, "court");
  assert.throws(() => payDue(owner, "challan", "TN01EV2025", "TN-CH-0099"), /court/);
  assert.throws(() => submitApplication(owner, "transfer-of-ownership", "TN01EV2025", {}, { buyer_mobile: "9000000002" }), /court/);
});

test("reporting lines decide who may issue memos, decide, suspend and dismiss", () => {
  const users = db().users;
  // AC-ORG-1: each officer's chain runs up to the state.
  assert.deepEqual(chainOf(users, "clerk1").map((u) => u.id), ["approver1", "rto1", "admin1"]);
  assert.ok(teamOf(users, "approver1").some((u) => u.id === "inspector1"));
  // AC-DIS-1: only someone above in the chain issues a memo; a peer or junior cannot; a major charge needs the office head or above.
  assert.throws(() => memo(user("clerk2"), "clerk1", "minor", "Late files"), /reporting chain/);
  assert.throws(() => memo(user("approver1"), "clerk1", "major", "Bribe demanded"), /office head/);
  const minor = memo(user("approver1"), "clerk1", "minor", "Files kept idle for ten days");
  assert.deepEqual(disciplineEvents(users, user("clerk1"), minor), ["reply"]);
  disciplineStep(user("clerk1"), minor.id, "reply", "System was down that week");
  // AC-DIS-2: the office head decides a minor charge, with only minor penalties.
  assert.throws(() => disciplineStep(user("rto1"), minor.id, "decide", "Proved", "dismissal"), /allowed for this charge/);
  assert.equal(disciplineStep(user("rto1"), minor.id, "decide", "Reply accepted in part", "warning").penalty, "warning");

  // AC-DIS-3: suspension only pending a major charge; it releases held files and stops work on files.
  const clerk = users.find((u) => u.id === "clerk1")!;
  assert.throws(() => suspendOfficer(user("rto1"), "clerk1", "Pending inquiry", minor.id), /major charge/);
  const major = memo(user("rto1"), "clerk1", "major", "Demanded money to clear a file (sample)");
  const held = db().applications.find((a) => a.status === "in_progress")!;
  held.assigneeId = "clerk1";
  assert.throws(() => suspendOfficer(user("approver1"), "clerk1", "Pending inquiry", major.id), /office head/);
  suspendOfficer(user("rto1"), "clerk1", "Pending inquiry into the charge", major.id);
  assert.equal(onDuty(clerk), false);
  assert.equal(db().applications.find((a) => a.no === held.no)!.assigneeId, null);
  // AC-DIS-4: HR inquires, never the issuer; the state decides a major charge, never the issuer.
  disciplineStep(user("clerk1"), major.id, "reply", "I deny the charge");
  assert.deepEqual(disciplineEvents(users, user("rto1"), db().discipline.find((c) => c.id === major.id)!), []);
  disciplineStep(user("hr1"), major.id, "inquiry", "Charge proved on the evidence");
  assert.throws(() => disciplineStep(user("rto1"), major.id, "decide", "Proved", "dismissal"), /Not allowed/);
  const order = disciplineStep(user("admin1"), major.id, "decide", "Charge proved after inquiry", "dismissal");
  // AC-DIS-5: dismissal waits for the appeal period, then ends access and opens a vacancy.
  assert.throws(() => enforceSeparation(user("hr1"), major.id), /appeal period/);
  order.decidedAt = new Date(Date.now() - 31 * 86_400_000).toISOString();
  const vacancies = db().vacancies.length;
  enforceSeparation(user("hr1"), major.id);
  assert.equal(clerk.active, false);
  assert.equal(db().vacancies.length, vacancies + 1);
  assert.equal(db().vacancies.at(-1)!.reportsTo, "approver1");
  assert.throws(() => reviewSuspended(user("rto1"), "clerk1", false, "Revoke"), /Unknown|Not suspended/);
});

test("report exports cannot smuggle spreadsheet formulas", () => {
  assert.equal(toCsv([{ a: "=HYPERLINK(1)", b: 'say "hi"', c: null }]), '"a","b","c"\r\n"\'=HYPERLINK(1)","say ""hi""",""\r\n');
});

test("platform changes need a second administrator and nothing is deleted", () => {
  const a = user("platform1"), b = user("platform2");
  // AC-PLAT-1: only platform administrators propose; nobody approves their own change; a rejection needs a reason.
  assert.throws(() => propose(user("admin1"), { kind: "designation_add", name: "Office Superintendent" }, "Needed for the new wing"), /platform administrators/);
  const post = propose(a, { kind: "designation_add", name: "Office Superintendent" }, "Needed for the new wing");
  assert.throws(() => decide(a, post.id, true, ""), /Another administrator/);
  assert.throws(() => propose(b, { kind: "designation_add", name: "office superintendent" }, "Same again please"), /already waiting/);
  assert.throws(() => decide(b, post.id, false, ""), /why/);
  decide(b, post.id, true, "");
  assert.ok(db().designations.includes("Office Superintendent"));

  // AC-PLAT-2: reporting lines are frozen; designations come from the list.
  assert.throws(() => propose(a, { kind: "reports_to", officer: "inspector1", to: "rto1" }, "Inspections report to the RTO directly"), /frozen/);
  assert.equal(db().users.find((u) => u.id === "inspector1")!.reportsTo, "approver1");
  assert.throws(() => propose(a, { kind: "post", officer: "clerk2", post: "Chief" }, "Promotion order"), /from the list/);

  // AC-PLAT-3: a proposal is refused if the record changed after it was made.
  const one = propose(a, { kind: "office_update", code: "TN41", name: "Pollachi Regional Transport Office", regionId: "pollachi" }, "Full name on the board");
  const svc = SERVICES.find((x) => x.slug === "change-of-address")!;
  const old = svc.stages.map((st) => st.slaDays);
  const sla = propose(b, { kind: "sla", service: svc.slug, days: old.map((d) => d + 1) }, "Charter revised");
  db().offices.find((o) => o.code === "TN41")!.name = "Edited elsewhere";
  assert.throws(() => decide(b, one.id, true, ""), /changed after/);
  withdrawProposal(a, one.id);
  decide(a, sla.id, true, "");
  assert.deepEqual(svc.stages.map((st) => st.slaDays), old.map((d) => d + 1));
  svc.stages.forEach((st, i) => { st.slaDays = old[i]!; });

  // AC-PLAT-4: a region with offices or regions under it cannot be archived; codes are never reused.
  assert.throws(() => propose(a, { kind: "region_archive", id: "coimbatore" }, "Merged district"), /under it/);
  assert.throws(() => propose(a, { kind: "office_register", code: "TN41", name: "Another", regionId: "pollachi" }, "New office"), /never reused/);
  const reg = propose(a, { kind: "office_register", code: "TN999", name: "Sample new office", regionId: "aliyar" }, "Opened this year");
  decide(b, reg.id, true, "");

  // AC-PLAT-5: archiving an office with open files and staff needs a successor; everything moves and the snapshot records it.
  const open = db().applications.filter((x) => x.office === DEMO_OFFICE && (x.status === "in_progress" || x.status === "with_applicant")).map((x) => x.no);
  assert.ok(open.length > 0);
  assert.throws(() => propose(a, { kind: "office_archive", code: DEMO_OFFICE, transferTo: null }, "Office closed"), /takes them over/);
  const close = propose(a, { kind: "office_archive", code: DEMO_OFFICE, transferTo: "TN2" }, "Office merged into TN2");
  decide(b, close.id, true, "Government order seen");
  const archived = db().offices.find((o) => o.code === DEMO_OFFICE)!;
  assert.equal(archived.status, "archived");
  assert.deepEqual(archived.archived!.snapshot.filesMoved, open);
  assert.ok(open.every((no) => db().applications.find((x) => x.no === no)!.office === "TN2"));
  assert.equal(db().users.find((u) => u.id === "clerk2")!.office, "TN2");
  assert.equal(archived.archived!.approvedBy, "platform2");
  assert.ok(!(archived.archived!.snapshot.staffMoved as { id: string }[]).some((x) => x.id === "dealer1"), "dealers are listed apart from staff");
  // New applications go to the office that took over.
  storeDocument(user("citizen1"), { service: "duplicate-rc", subject: "TN01EV2025", key: "damaged" }, "card.png", PNG);
  assert.equal(submitApplication(user("citizen1"), "duplicate-rc", "TN01EV2025", { reason: "damaged" }, {}).office, "TN2");
  // Restored the same way; the archive record stays.
  decide(a, propose(b, { kind: "office_restore", code: DEMO_OFFICE }, "Merger reversed").id, true, "");
  assert.equal(archived.status, "active");
  assert.ok(archived.archived);

  // AC-PLAT-6: leader entries start empty, accept only official https links, and are archived with their region.
  const entry = db().leaders.find((l) => l.regionId === "aliyar")!;
  assert.equal(entry.name, null);
  assert.equal(entry.designation, null);
  assert.throws(() => propose(a, { kind: "leader_set", id: entry.id, name: "X", designation: "Y", email: null, source: "http://example.org" }, "From the site"), /https/);
  assert.throws(() => propose(a, { kind: "region_archive", id: "aliyar" }, "Village merged"), /Offices are registered/);
  decide(b, propose(a, { kind: "office_archive", code: "TN999", transferTo: null }, "Not opened after all").id, true, "");
  decide(b, propose(a, { kind: "region_archive", id: "aliyar" }, "Village merged").id, true, "");
  assert.equal(entry.status, "archived");
  assert.deepEqual(db().regions.find((r) => r.id === "aliyar")!.archived!.snapshot.leadersArchived, [entry.id]);
  assert.ok(db().regions.find((r) => r.id === "aliyar"), "kept, not deleted");
});

test("leaders see the 360° view, ask office heads for attention, and cannot touch files", async () => {
  const { insightData, raiseAttention, attentionStep } = await import("../src/lib/data/store.ts");
  const { childrenOf, select, measure, officerRows, forecast, backlog, pathTo } = await import("../src/lib/domain/insights.ts");
  const { canSeeInsights } = await import("../src/lib/domain/attention.ts");
  const user = (id: string) => db().users.find((u) => u.id === id)!;
  const leader = user("leader1");

  // AC-LEAD-1: who sees what. The office head sees only their office; clerks and citizens nothing.
  assert.ok(canSeeInsights(leader) && canSeeInsights(user("admin1")) && canSeeInsights(user("rto1")));
  assert.ok(!canSeeInsights(user("clerk2")) && !canSeeInsights(user("citizen1")));
  assert.throws(() => insightData(user("clerk2")), /Not available/);
  const office = insightData(user("rto1"));
  assert.deepEqual([...new Set(office.facts.map((f) => f.office))], [user("rto1").office]);

  // AC-LEAD-2: the dataset carries file numbers, never applicants or vehicles.
  const d = insightData(leader);
  const sample = JSON.stringify(d.facts.slice(0, 50));
  assert.ok(!/applicantId|vehicle|citizen1|TN01AB1234/.test(sample));

  // AC-LEAD-3: drill down state → district → office → officer; totals add up at each level.
  const s = { node: d.root, category: null, stage: null, days: 90 };
  const districts = childrenOf(d, s);
  assert.deepEqual(districts.map((c) => c.label), ["Chennai", "Coimbatore", "Madurai"]);
  assert.equal(districts.reduce((n, c) => n + c.m.open, 0), measure(select(d, s), 90, d.now).open);
  const madurai = childrenOf(d, { ...s, node: districts[2]!.node! });
  assert.equal(madurai[0]!.label, "TN64 Madurai (Central)");
  const desks = childrenOf(d, { ...s, node: madurai[0]!.node! });
  assert.ok(desks.some((c) => c.label === "Not taken yet"));
  assert.deepEqual(pathTo(d, { type: "office", id: "TN64" }).map((p) => p.id), ["tn", "madurai", "madurai-city", "TN64"]);

  // AC-LEAD-4: the bottlenecks in the sample are found: Madurai approvals, the slow Coimbatore clerk.
  const rows = officerRows(d, s);
  assert.equal(rows[0]!.id, "s-tn64-p");
  assert.ok(rows.find((r) => r.id === "s-tn66-b")!.bottleneck);
  assert.ok(!rows.find((r) => r.id === "s-tn2-a")!.bottleneck);

  // AC-LEAD-5: the forecast starts from today's backlog and its band contains the central line.
  const f = forecast(d.facts.filter((x) => x.office === "TN64"), d.now);
  assert.equal(f.start, backlog(d.facts.filter((x) => x.office === "TN64"), 1, d.now)[0]!.open);
  assert.ok(f.points.every((p) => p.low <= p.open && p.open <= p.high));
  assert.ok(f.points.at(-1)!.open > f.start, "the Madurai backlog is growing");

  // AC-LEAD-6: a note goes to the office head, lists the late files, and follows the 15 + 15 day process.
  assert.throws(() => raiseAttention(user("admin1"), { office: "TN66", region: null, category: null }, "Please clear the backlog."), /Only a leader/);
  attentionStep(leader, "AN1", "close", "Thank you for the report."); // the earlier Coimbatore note
  const note = raiseAttention(leader, { office: "TN66", region: null, category: null }, "Please clear the late files in order of age.");
  assert.equal(note.to, "s-tn66-h");
  assert.ok(note.files.length > 0 && note.files.every((no) => no.startsWith("DEMO-")));
  assert.equal(Math.round((Date.parse(note.ackDue) - Date.parse(note.raisedAt)) / 86_400_000), 15);
  assert.throws(() => raiseAttention(leader, { office: "TN66", region: null, category: null }, "Again, please clear these."), /already awaits/);
  assert.throws(() => attentionStep(user("clerk2"), note.id, "acknowledge", ""), /not yours/);
  attentionStep(user("s-tn66-h"), note.id, "acknowledge", "Received.");
  assert.throws(() => attentionStep(user("s-tn66-h"), note.id, "reply", "Done."), /what was done/);
  attentionStep(user("s-tn66-h"), note.id, "reply", "Two desks cleared the oldest files; the rest within ten days.");
  // Not satisfied: escalate along the reporting line to the Transport Commissioner, with fresh time limits.
  attentionStep(leader, note.id, "escalate", "The reply does not give dates for every file.");
  const up = db().attention.find((n) => n.id === note.id)!;
  assert.equal(up.to, "admin1");
  assert.equal(up.status, "open");
  attentionStep(user("admin1"), note.id, "reply", "Reviewed with the office head; all files listed will be decided by the 31st.");
  assert.throws(() => attentionStep(leader, note.id, "escalate", "Still not good enough."), /head of the department/);
  attentionStep(leader, note.id, "close", "Thank you.");

  // A unit office with no head: the note goes to the Transport Commissioner.
  assert.equal(raiseAttention(leader, { office: "TN633", region: null, category: null }, "Please look at the unit office queue.").to, "admin1");

  // AC-LEAD-7: files on an open note are marked for special attention.
  const marked = insightData(leader).facts.filter((x) => x.attention);
  assert.ok(marked.length > 0 && marked.every((x) => x.status === "open"));
});

test("every translation has all the messages and service names", () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const english = Object.keys(read("../src/lib/i18n/messages/en.json")).sort();
  const files = readdirSync(new URL("../src/lib/i18n/messages/", import.meta.url));
  for (const file of files) {
    const lang = file.replace(".json", "");
    const messages = read(`../src/lib/i18n/messages/${file}`);
    assert.deepEqual(Object.keys(messages).sort(), english, lang);
    assert.ok(Object.values(messages).every((v) => typeof v === "string" && v.trim()), lang);
    assert.ok(isTranslated(lang), `${lang} is registered`);
    for (const service of read("../data/reference/services.json")) {
      assert.ok(service.name[lang] && service.summary[lang], `${lang} ${service.slug}`);
    }
  }
});
