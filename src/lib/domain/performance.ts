import { RuleError, type Application, type Complaint, type Role, type User } from "./types.ts";

export const THRESHOLDS = {
  windowDays: 90,
  minStages: 20,
  coachingBreachRate: 0.1,
  reviewBreachRate: 0.25,
  reviewConfirmedComplaints: 3,
  planDays: 90,
  appealDays: 30,
};

export type Signal = "none" | "coaching" | "review";

export function assess(officerId: string, apps: Application[], complaints: Complaint[], now = new Date()) {
  const since = now.getTime() - THRESHOLDS.windowDays * 86_400_000;
  const stages = apps
    .flatMap((a) => a.history)
    .filter((h) => h.actorId === officerId && !h.excused && Date.parse(h.endedAt) >= since);
  const breached = stages.filter((h) => h.breached).length;
  const breachRate = stages.length ? breached / stages.length : 0;
  const confirmed = complaints.filter((c) => c.officerId === officerId && c.status === "confirmed").length;
  const enough = stages.length >= THRESHOLDS.minStages;

  let signal: Signal = "none";
  if (confirmed >= THRESHOLDS.reviewConfirmedComplaints || (enough && breachRate > THRESHOLDS.reviewBreachRate)) {
    signal = "review";
  } else if (enough && breachRate > THRESHOLDS.coachingBreachRate) {
    signal = "coaching";
  }
  return { stages: stages.length, breached, breachRate, confirmed, signal };
}

export type CaseStep =
  | "review" | "plan_active" | "show_cause" | "reply_received" | "hearing_done"
  | "separation_ordered" | "closed" | "offboarded";

export type CaseEvent =
  | "start_plan" | "dismiss" | "plan_met" | "plan_not_met" | "record_reply"
  | "record_hearing" | "retain" | "order_separation" | "appeal_allowed" | "offboard";

/** Each event: the step it starts from, the step it leads to, and who may record it. */
export const CASE_RULES: Record<CaseEvent, { from: CaseStep; to: CaseStep; by: Role[]; label: string }> = {
  start_plan:       { from: "review", to: "plan_active", by: ["hr"], label: "Start improvement plan" },
  dismiss:          { from: "review", to: "closed", by: ["hr"], label: "Close, no action" },
  plan_met:         { from: "plan_active", to: "closed", by: ["rto"], label: "Plan met" },
  plan_not_met:     { from: "plan_active", to: "show_cause", by: ["rto"], label: "Plan not met: issue show-cause" },
  record_reply:     { from: "show_cause", to: "reply_received", by: ["hr"], label: "Record written reply" },
  record_hearing:   { from: "reply_received", to: "hearing_done", by: ["hr"], label: "Record hearing" },
  retain:           { from: "hearing_done", to: "closed", by: ["state_admin"], label: "Order: retain" },
  order_separation: { from: "hearing_done", to: "separation_ordered", by: ["state_admin"], label: "Order: separate" },
  appeal_allowed:   { from: "separation_ordered", to: "closed", by: ["state_admin"], label: "Appeal allowed" },
  offboard:         { from: "separation_ordered", to: "offboarded", by: ["state_admin"], label: "Offboard and open vacancy" },
};

export interface PerformanceCase {
  id: string;
  officerId: string;
  step: CaseStep;
  openedBy: string;
  orderedAt: string | null;
  log: { at: string; by: string; event: CaseEvent | "open"; reason: string }[];
}

export function availableEvents(c: PerformanceCase, actor: User): CaseEvent[] {
  return (Object.keys(CASE_RULES) as CaseEvent[]).filter((e) => {
    const rule = CASE_RULES[e];
    if (!actor.active || rule.from !== c.step) return false;
    // Officers may file their own written reply, and nothing else on their own case.
    if (actor.id === c.officerId) return e === "record_reply";
    return rule.by.includes(actor.role);
  });
}

export function advanceCase(
  c: PerformanceCase,
  actor: User,
  event: CaseEvent,
  reason: string,
  now = new Date(),
): PerformanceCase {
  if (!availableEvents(c, actor).includes(event)) throw new RuleError("Not allowed for this user or step.");
  const why = reason.trim().slice(0, 500);
  if (!why) throw new RuleError("A written reason is required.");
  if (event === "order_separation" && actor.id === c.openedBy) {
    throw new RuleError("The person who opened the case cannot issue the order.");
  }
  if (event === "offboard") {
    const appealEnds = Date.parse(c.orderedAt ?? "") + THRESHOLDS.appealDays * 86_400_000;
    if (!(now.getTime() >= appealEnds)) throw new RuleError("The appeal period has not ended.");
  }
  return {
    ...c,
    step: CASE_RULES[event].to,
    orderedAt: event === "order_separation" ? now.toISOString() : c.orderedAt,
    log: [...c.log, { at: now.toISOString(), by: actor.id, event, reason: why }],
  };
}
