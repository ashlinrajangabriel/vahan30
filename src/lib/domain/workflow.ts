import { onDuty } from "./discipline.ts";
import { isFileItem } from "./documents.ts";
import { resolveEscalations } from "./escalation.ts";
import { addWorkingDays, slaState } from "./sla.ts";
import { RuleError, type Application, type Role, type Service, type User } from "./types.ts";

export type Action = "forward" | "return" | "reject" | "resubmit";

export function currentStage(app: Application, service: Service) {
  const stage = service.stages[app.stageIndex];
  if (!stage) throw new RuleError("Unknown stage");
  return stage;
}

export function dueAt(app: Application, service: Service): Date {
  return addWorkingDays(new Date(app.stageStartedAt), currentStage(app, service).slaDays);
}

export const awaitingConsent = (app: Application) => app.consents.some((c) => !c.givenAt);

/** A lender or buyer confirms or refuses. The officer's clock starts after the last confirmation. */
export function respondConsent(app: Application, actor: User, accept: boolean, expectedVersion: number, now = new Date()): Application {
  if (expectedVersion !== app.version) throw new RuleError("The file changed. Reload and try again.");
  const pending = app.consents.find((c) => c.userId === actor.id && !c.givenAt);
  if (!actor.active || app.status !== "in_progress" || !pending) throw new RuleError("Nothing is waiting for your confirmation.");
  const version = app.version + 1;
  if (!accept) return { ...app, version, status: "rejected", note: `Refused by the ${pending.party === "buyer" ? "buyer" : "lender"}.` };
  const consents = app.consents.map((c) => (c === pending ? { ...c, givenAt: now.toISOString() } : c));
  const done = consents.every((c) => c.givenAt);
  return { ...app, version, consents, stageStartedAt: done ? now.toISOString() : app.stageStartedAt };
}

/** Items the applicant supplied, which an officer must verify. */
export const suppliedItems = (app: Application) => app.checks.filter((c) => c.status === "upload");

/** Could this officer work the current stage, ignoring who has taken it? */
export function eligible(app: Application, service: Service, actor: User): boolean {
  if (!onDuty(actor) || app.status !== "in_progress" || awaitingConsent(app)) return false;
  return (
    actor.role === currentStage(app, service).role &&
    actor.office === app.office &&
    actor.id !== app.applicantId &&
    !app.history.some((h) => h.actorId === actor.id && h.role !== actor.role)
  );
}

/** An officer takes the file, so the applicant and supervisors see who has it. */
export function claim(app: Application, service: Service, actor: User): Application {
  if (!eligible(app, service, actor)) throw new RuleError("Not allowed for this user.");
  if (app.assigneeId && app.assigneeId !== actor.id) throw new RuleError("Another officer has this file.");
  return { ...app, assigneeId: actor.id, version: app.version + 1 };
}

/** The office head can free a file held by someone who is away. */
export function release(app: Application, actor: User): Application {
  if (!actor.active || actor.role !== "rto" || actor.office !== app.office) throw new RuleError("Only the office head can reassign.");
  return { ...app, assigneeId: null, version: app.version + 1 };
}

/** The applicant may withdraw any file that is not yet decided. */
export function withdraw(app: Application, actor: User, expectedVersion: number): Application {
  if (actor.id !== app.applicantId) throw new RuleError("Only the applicant can withdraw.");
  if (app.status !== "in_progress" && app.status !== "with_applicant") throw new RuleError("This file is already decided.");
  if (expectedVersion !== app.version) throw new RuleError("The file changed. Reload and try again.");
  return { ...app, status: "withdrawn", assigneeId: null, note: "Withdrawn by the applicant", version: app.version + 1,
    escalations: app.escalations.map((e) => (e.resolvedAt ? e : { ...e, resolvedAt: new Date().toISOString() })) };
}

export function canAct(app: Application, service: Service, actor: User): boolean {
  if (!onDuty(actor)) return false;
  if (app.status === "with_applicant") return actor.id === app.applicantId;
  if (app.status !== "in_progress" || awaitingConsent(app)) return false;
  return (
    (app.assigneeId === null || app.assigneeId === actor.id) &&
    actor.role === currentStage(app, service).role &&
    actor.office === app.office &&
    actor.id !== app.applicantId &&
    !app.history.some((h) => h.actorId === actor.id && h.role !== actor.role)
  );
}

export function transition(
  app: Application,
  service: Service,
  actor: User,
  input: {
    action: Action; note?: string; expectedVersion: number;
    /** Supplied items the officer checked and found correct. */
    verified?: string[];
    /** Supplied items to send back for correction. */
    items?: string[];
    /** Corrected values from the applicant, by item. */
    values?: Record<string, string>;
    /** New documents from the applicant for returned items: id and a description. */
    docs?: Record<string, { id: string; label: string }>;
    /** Items whose current document this officer has opened. */
    viewed?: string[];
  },
  now = new Date(),
): Application {
  if (input.expectedVersion !== app.version) throw new RuleError("The file changed. Reload and try again.");
  if (!canAct(app, service, actor)) throw new RuleError("Not allowed for this user.");

  const note = input.note?.trim().slice(0, 500) || null;
  const base = { ...app, note, version: app.version + 1 };

  if (app.status === "with_applicant") {
    if (input.action !== "resubmit") throw new RuleError("Only resubmission is possible.");
    if (!note) throw new RuleError("Say what you corrected.");
    const values = input.values ?? {};
    const docs = input.docs ?? {};
    const missing = app.returnItems.filter((k) => (isFileItem(k) ? !docs[k] : !values[k]?.trim()));
    if (missing.length) throw new RuleError(missing.some(isFileItem) ? "Upload a new document for every item asked for." : "Give a corrected value for every item asked for.");
    const fixed = Object.fromEntries(app.returnItems.map((k) => [k, isFileItem(k) ? docs[k]!.label : values[k]!.trim().replace(/\s+/g, " ").slice(0, k === "new_address" ? 200 : 60)]));
    const checks = app.checks.map((c) => (c.key in fixed
      ? { ...c, detail: `${isFileItem(c.key) ? "File" : "Given"}: ${fixed[c.key]} (corrected)`, ...(docs[c.key] ? { doc: docs[c.key]!.id } : {}) }
      : c));
    const verified = Object.fromEntries(Object.entries(app.verified).filter(([k]) => !(k in fixed)));
    base.checks = checks;
    base.request = { ...app.request, ...fixed };
    base.verified = verified;
    base.returnItems = [];
    const reply = {
      role: actor.role, action: "resubmit" as const, actorId: actor.id,
      startedAt: app.stageStartedAt, endedAt: now.toISOString(), breached: false, excused: true,
    };
    // The stage clock restarts when the file comes back from the applicant.
    return { ...base, history: [...app.history, reply], status: "in_progress", stageStartedAt: now.toISOString() };
  }
  if (input.action === "resubmit") throw new RuleError("The file is not with the applicant.");
  if (input.action !== "forward" && !note) throw new RuleError("A reason is required.");

  const stage = currentStage(app, service);
  const supplied = suppliedItems(app).map((c) => c.key);
  if (input.action === "forward" && stage.role === "clerk") {
    const unchecked = supplied.filter((k) => !app.verified[k] && !input.verified?.includes(k));
    if (unchecked.length) throw new RuleError("Verify every item the applicant supplied before forwarding.");
  }
  if (input.action === "forward" && stage.role === "inspector" && !note) throw new RuleError("Record the inspection result.");
  // A document cannot be marked correct by someone who has not opened it.
  const unseen = (input.verified ?? []).filter((k) => supplied.includes(k) && isFileItem(k) && app.checks.some((c) => c.key === k && c.doc) && !input.viewed?.includes(k));
  if (unseen.length) throw new RuleError("Open each document before marking it correct.");
  const items = (input.items ?? []).filter((k) => supplied.includes(k));
  if (input.action === "return" && supplied.length && !items.length) throw new RuleError("Pick what the applicant must correct.");
  for (const k of input.verified ?? []) if (supplied.includes(k)) base.verified = { ...base.verified, [k]: actor.id };
  const history = [
    ...app.history,
    {
      role: stage.role,
      action: input.action,
      actorId: actor.id,
      startedAt: app.stageStartedAt,
      endedAt: now.toISOString(),
      breached: slaState(new Date(app.stageStartedAt), stage.slaDays, now) === "breached",
      excused: app.outage !== null,
    },
  ];
  base.outage = null;
  base.escalations = resolveEscalations(app, now);

  if (input.action === "return") return { ...base, history, status: "with_applicant", assigneeId: null, returnItems: items };
  if (input.action === "reject") return { ...base, history, status: "rejected", assigneeId: null };

  const next = app.stageIndex + 1;
  if (next >= service.stages.length) return { ...base, history, status: "approved", assigneeId: null };
  return { ...base, history, stageIndex: next, stageStartedAt: now.toISOString(), assigneeId: null };
}

/** Excuses the current stage from performance figures while systems are down. */
export function markOutage(app: Application, actor: User, reason: string, expectedVersion: number): Application {
  if (expectedVersion !== app.version) throw new RuleError("The file changed. Reload and try again.");
  if (!actor.active || actor.role !== "rto" || actor.office !== app.office || app.status !== "in_progress") {
    throw new RuleError("Only the registering authority of this office can record an outage.");
  }
  const why = reason.trim().slice(0, 500);
  if (!why) throw new RuleError("A reason is required.");
  return { ...app, outage: why, version: app.version + 1 };
}

export interface TimelineStep {
  key: string;
  state: "done" | "now" | "todo";
  /** Role or event, used to pick the label. */
  kind: "submitted" | "consents" | "decision" | Role;
  at: Date | null;
  /** True when `at` is an estimate or a due date rather than a recorded time. */
  planned: boolean;
  slaDays?: number;
  waitingFor?: ("financier" | "buyer")[];
}

/** One line per stage of the service, with recorded, due or estimated dates. */
export function timeline(app: Application, service: Service, now = new Date()): TimelineStep[] {
  const steps: TimelineStep[] = [{ key: "submitted", kind: "submitted", state: "done", at: new Date(app.submittedAt), planned: false }];
  const pending = app.consents.filter((c) => !c.givenAt);
  if (app.consents.length) {
    const last = app.consents.map((c) => c.givenAt).filter(Boolean).sort().at(-1);
    steps.push({ key: "consents", kind: "consents", state: pending.length ? (app.status === "in_progress" ? "now" : "todo") : "done",
      at: pending.length ? null : new Date(last!), planned: false, waitingFor: pending.map((c) => c.party) });
  }
  const open = app.status === "in_progress" || app.status === "with_applicant";
  const due = open && !pending.length ? dueAt(app, service) : null;
  // Once a stage is late, later estimates count from today rather than from the missed date.
  let next: Date | null = due && due < now ? now : due;
  service.stages.forEach((stage, i) => {
    const cleared = app.history.findLast((h) => h.role === stage.role && h.action === "forward");
    const base = { key: `stage-${i}`, kind: stage.role, slaDays: stage.slaDays };
    if (i < app.stageIndex || app.status === "approved") steps.push({ ...base, state: "done", at: cleared ? new Date(cleared.endedAt) : null, planned: false });
    else if (i === app.stageIndex && open && !pending.length) steps.push({ ...base, state: "now", at: due, planned: true });
    else {
      if (next) next = addWorkingDays(next, stage.slaDays);
      steps.push({ ...base, state: "todo", at: next, planned: true });
    }
  });
  const decided = app.history.at(-1);
  steps.push({ key: "decision", kind: "decision", state: open ? "todo" : "done",
    at: !open && decided ? new Date(decided.endedAt) : next, planned: open });
  return steps;
}
