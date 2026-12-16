import { addWorkingDays, slaState } from "./sla.ts";
import { RuleError, type Application, type Service, type User } from "./types.ts";

export type Action = "forward" | "return" | "reject" | "resubmit";

export function currentStage(app: Application, service: Service) {
  const stage = service.stages[app.stageIndex];
  if (!stage) throw new RuleError("Unknown stage");
  return stage;
}

export function dueAt(app: Application, service: Service): Date {
  return addWorkingDays(new Date(app.stageStartedAt), currentStage(app, service).slaDays);
}

export function canAct(app: Application, service: Service, actor: User): boolean {
  if (!actor.active) return false;
  if (app.status === "with_applicant") return actor.id === app.applicantId;
  if (app.status !== "in_progress") return false;
  return (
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
  input: { action: Action; note?: string; expectedVersion: number },
  now = new Date(),
): Application {
  if (input.expectedVersion !== app.version) throw new RuleError("The file changed. Reload and try again.");
  if (!canAct(app, service, actor)) throw new RuleError("Not allowed for this user.");

  const note = input.note?.trim().slice(0, 500) || null;
  const base = { ...app, note, version: app.version + 1 };

  if (app.status === "with_applicant") {
    if (input.action !== "resubmit") throw new RuleError("Only resubmission is possible.");
    if (!note) throw new RuleError("Say what you corrected.");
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

  if (input.action === "return") return { ...base, history, status: "with_applicant", assigneeId: null };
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
