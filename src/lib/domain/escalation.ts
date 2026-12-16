/**
 * Citizen escalation of a late file. Modelled on the first and second appeal
 * in the state Right to Public Services Acts: each level has a fixed time to
 * act, after which the escalation climbs on its own until the file moves.
 */
import { addWorkingDays, slaState } from "./sla.ts";
import { RuleError, type Application, type Role, type Service, type User } from "./types.ts";

export const LADDER: { role: Role; title: string; days: number }[] = [
  { role: "rto", title: "Office head (RTO)", days: 2 },
  { role: "state_admin", title: "Transport Commissioner", days: 2 },
  { role: "vigilance", title: "Grievance and vigilance cell", days: 2 },
];

export interface Escalation {
  raisedAt: string;
  raisedBy: string;
  stageIndex: number;
  responses: { at: string; by: string; level: number; note: string }[];
  /** Set when the file leaves the late stage. */
  resolvedAt: string | null;
}

export const openEscalation = (app: Application) => app.escalations.find((e) => !e.resolvedAt);

/** Current level (0-based) and when it climbs next, if it still can. */
export function levelOf(e: Escalation, now = new Date()): { level: number; nextAt: Date | null } {
  let level = 0;
  let next = addWorkingDays(new Date(e.raisedAt), LADDER[0]!.days);
  while (level < LADDER.length - 1 && next <= now) {
    level += 1;
    next = addWorkingDays(next, LADDER[level]!.days);
  }
  return { level, nextAt: level < LADDER.length - 1 ? next : null };
}

/** Why the applicant cannot escalate, or null when they can. */
export function escalationBlock(app: Application, service: Service, actor: User | undefined, now = new Date()): string | null {
  if (!actor || actor.id !== app.applicantId) return "Only the applicant can escalate.";
  if (app.status !== "in_progress" || app.consents.some((c) => !c.givenAt)) return "The file is not with the office.";
  if (openEscalation(app)) return "Already escalated.";
  const stage = service.stages[app.stageIndex]!;
  if (slaState(new Date(app.stageStartedAt), stage.slaDays, now) !== "breached") return "The time limit has not passed yet.";
  return null;
}

export function escalate(app: Application, service: Service, actor: User, now = new Date()): Application {
  const block = escalationBlock(app, service, actor, now);
  if (block) throw new RuleError(block);
  const e: Escalation = { raisedAt: now.toISOString(), raisedBy: actor.id, stageIndex: app.stageIndex, responses: [], resolvedAt: null };
  return { ...app, escalations: [...app.escalations, e], version: app.version + 1 };
}

/** May this officer record action on the escalation at its current level? */
export function canRespond(app: Application, actor: User, now = new Date()): boolean {
  const e = openEscalation(app);
  if (!e || !actor.active) return false;
  const holder = LADDER[levelOf(e, now).level]!;
  return actor.role === holder.role && (actor.office === null || actor.office === app.office);
}

/** Records what the level holder did. The climb stops only when the file moves. */
export function respond(app: Application, actor: User, note: string, now = new Date()): Application {
  const text = note.trim().slice(0, 500);
  if (!canRespond(app, actor, now)) throw new RuleError("This escalation is not at your level.");
  if (!text) throw new RuleError("Record the action taken.");
  const e = openEscalation(app)!;
  const updated = { ...e, responses: [...e.responses, { at: now.toISOString(), by: actor.id, level: levelOf(e, now).level, note: text }] };
  return { ...app, escalations: app.escalations.map((x) => (x === e ? updated : x)), version: app.version + 1 };
}

/** Closes the open escalation when staff act on the late stage. */
export const resolveEscalations = (app: Application, now: Date): Application["escalations"] =>
  app.escalations.map((e) => (e.resolvedAt ? e : { ...e, resolvedAt: now.toISOString() }));
