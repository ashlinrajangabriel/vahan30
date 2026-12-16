import assert from "node:assert/strict";
import { test } from "node:test";
import { db, saveApplication, seed, submitApplication } from "../src/lib/data/store.ts";
import { requirements } from "../src/lib/domain/requirements.ts";
import { advanceCase, assess, type PerformanceCase } from "../src/lib/domain/performance.ts";
import { normaliseVehicle, officesByState, SERVICES, STATES } from "../src/lib/domain/reference.ts";
import { addWorkingDays, slaState } from "../src/lib/domain/sla.ts";
import { canAct, markOutage, respondConsent, timeline, transition } from "../src/lib/domain/workflow.ts";

const at = (s: string) => new Date(s);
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
  assert.throws(() => submitApplication(user("citizen1"), "duplicate-rc", "TN01AB1234", { reason: "lost" }), /required/);

  let app = submitApplication(user("citizen1"), "transfer-of-ownership", "TN01AB1234");
  const service = SERVICES.find((s) => s.slug === app.service)!;
  assert.equal(canAct(app, service, user("clerk1")), false);
  assert.throws(() => respondConsent(app, user("clerk1"), true, app.version), /Nothing is waiting/);
  app = respondConsent(app, user("financier1"), true, app.version);
  assert.equal(canAct(app, service, user("clerk1")), false);
  app = respondConsent(app, user("citizen2"), true, app.version);
  app = transition(app, service, user("clerk1"), { action: "forward", expectedVersion: app.version });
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
  const done = timeline({ ...app, status: "approved", history: [] }, service);
  assert.ok(done.every((s) => s.state === "done"));
});
