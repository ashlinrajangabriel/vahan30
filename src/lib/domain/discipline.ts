import { RuleError, type User } from "./types.ts";

/**
 * Discipline follows the usual pattern of state Civil Services (Discipline and Appeal) Rules:
 * a memo states the charge, the officer replies in writing, a major charge needs an inquiry,
 * the disciplinary authority decides, and the officer may appeal to the authority above.
 * Periods and the names of penalties are samples; each state's rules govern.
 */
export const DISCIPLINE = { replyDays: 15, appealDays: 30, suspensionReviewDays: 90 };

/** Minor charges can end in a warning, censure or a withheld increment; major ones can end in removal or dismissal. */
export type Severity = "minor" | "major";
export const PENALTIES = {
  minor: ["dropped", "warning", "censure", "increment_withheld"],
  major: ["dropped", "warning", "censure", "increment_withheld", "removal", "dismissal"],
} as const;
export type Penalty = (typeof PENALTIES)["major"][number];
export const PENALTY_LABEL: Record<Penalty, string> = {
  dropped: "Charge dropped", warning: "Warning", censure: "Censure", increment_withheld: "Increment withheld",
  removal: "Removal from service", dismissal: "Dismissal from service",
};
export const SEPARATING: Penalty[] = ["removal", "dismissal"];

export type DisciplineStep = "memo_issued" | "reply_received" | "inquiry_done" | "decided" | "appealed" | "closed" | "separated";

export interface DisciplineCase {
  id: string;
  officerId: string;
  severity: Severity;
  charge: string;
  issuedBy: string;
  issuedAt: string;
  replyDue: string;
  step: DisciplineStep;
  penalty: Penalty | null;
  decidedBy: string | null;
  decidedAt: string | null;
  log: { at: string; by: string; what: string; note: string }[];
}

export interface Suspension {
  at: string;
  by: string;
  reason: string;
  /** It lapses unless reviewed and extended by this date. */
  reviewBy: string;
  caseId: string | null;
}

/** Everyone above this person, nearest first. */
export function chainOf(users: User[], id: string): User[] {
  const out: User[] = [];
  let next = users.find((u) => u.id === id)?.reportsTo ?? null;
  while (next && out.length < 10 && !out.some((u) => u.id === next)) {
    const boss = users.find((u) => u.id === next);
    if (!boss) break;
    out.push(boss);
    next = boss.reportsTo ?? null;
  }
  return out;
}

export const isAbove = (users: User[], boss: User, officerId: string) => chainOf(users, officerId).some((u) => u.id === boss.id);

/** Everyone below this person, in reporting order. */
export function teamOf(users: User[], id: string): User[] {
  const direct = users.filter((u) => u.reportsTo === id && u.active);
  return direct.flatMap((u) => [u, ...teamOf(users, u.id)]);
}

export const onDuty = (u: User) => u.active && !suspensionActive(u.suspension ?? null);

export function suspensionActive(s: Suspension | null, now = new Date()): boolean {
  return !!s && Date.parse(s.reviewBy) > now.getTime();
}

const reason = (text: string, what = "A written reason is required.") => {
  const r = text.trim().replace(/\s+/g, " ").slice(0, 500);
  if (r.length < 5) throw new RuleError(what);
  return r;
};

/** Anyone above the officer in the reporting chain may issue a memo; vigilance may after a complaint. */
export function canIssueMemo(users: User[], actor: User, officer: User): boolean {
  if (!onDuty(actor) || !officer.active || actor.id === officer.id || !officer.reportsTo) return false;
  return isAbove(users, actor, officer.id) || actor.role === "vigilance";
}

export function issueMemo(users: User[], actor: User, officer: User, severity: Severity, charge: string, id: string, now = new Date()): DisciplineCase {
  if (!canIssueMemo(users, actor, officer)) throw new RuleError("Only an officer above them in the reporting chain, or vigilance, can issue a memo.");
  if (severity === "major" && !["rto", "state_admin", "vigilance"].includes(actor.role)) throw new RuleError("A major charge memo is issued by the office head, vigilance or the state.");
  const at = now.toISOString();
  return {
    id, officerId: officer.id, severity, charge: reason(charge, "State the charge in writing."), issuedBy: actor.id, issuedAt: at,
    replyDue: new Date(now.getTime() + DISCIPLINE.replyDays * 86_400_000).toISOString(),
    step: "memo_issued", penalty: null, decidedBy: null, decidedAt: null,
    log: [{ at, by: actor.id, what: `${severity === "major" ? "Charge memo (major)" : "Memo (minor)"} issued`, note: charge.trim().slice(0, 500) }],
  };
}

/** Who decides: the office head for minor charges against office staff; the state for major charges and for the office head. */
export function canDecide(users: User[], actor: User, c: DisciplineCase): boolean {
  if (!onDuty(actor) || actor.id === c.officerId) return false;
  if (c.severity === "major") return actor.role === "state_admin" && actor.id !== c.issuedBy;
  return (actor.role === "rto" || actor.role === "state_admin") && isAbove(users, actor, c.officerId);
}

export type DisciplineEvent = "reply" | "no_reply" | "inquiry" | "decide" | "appeal" | "appeal_allowed" | "appeal_dismissed";

export function disciplineEvents(users: User[], actor: User, c: DisciplineCase, now = new Date()): DisciplineEvent[] {
  const out: DisciplineEvent[] = [];
  const own = actor.id === c.officerId;
  if (c.step === "memo_issued") {
    if (own) out.push("reply");
    else if (actor.role === "hr" && now.getTime() > Date.parse(c.replyDue)) out.push("no_reply");
  }
  // A major charge is inquired into by HR, never by whoever issued it.
  if (c.step === "reply_received" && c.severity === "major" && actor.role === "hr" && actor.id !== c.issuedBy) out.push("inquiry");
  if ((c.step === "reply_received" && c.severity === "minor") || c.step === "inquiry_done") if (canDecide(users, actor, c)) out.push("decide");
  if (c.step === "decided" && own && c.penalty !== "dropped" && now.getTime() <= Date.parse(c.decidedAt!) + DISCIPLINE.appealDays * 86_400_000) out.push("appeal");
  if (c.step === "appealed" && appellate(users, actor, c)) out.push("appeal_allowed", "appeal_dismissed");
  return out;
}

/** The appeal goes to the authority above the one who decided. Above the state it is the government, recorded by HR. */
function appellate(users: User[], actor: User, c: DisciplineCase): boolean {
  if (!onDuty(actor) || actor.id === c.decidedBy || actor.id === c.officerId) return false;
  const above = chainOf(users, c.decidedBy!)[0];
  return above ? actor.id === above.id : actor.role === "hr";
}

export function advanceDiscipline(
  users: User[], actor: User, c: DisciplineCase, event: DisciplineEvent, note: string, penalty?: string, now = new Date(),
): DisciplineCase {
  if (!disciplineEvents(users, actor, c, now).includes(event)) throw new RuleError("Not allowed for this user or step.");
  const text = reason(note);
  const at = now.toISOString();
  const log = (what: string) => [...c.log, { at, by: actor.id, what, note: text }];
  switch (event) {
    case "reply": return { ...c, step: "reply_received", log: log("Written reply") };
    case "no_reply": return { ...c, step: "reply_received", log: log("No reply by the due date") };
    case "inquiry": return { ...c, step: "inquiry_done", log: log("Inquiry report") };
    case "decide": {
      const allowed: readonly string[] = PENALTIES[c.severity];
      if (!penalty || !allowed.includes(penalty)) throw new RuleError("Pick a decision allowed for this charge.");
      const p = penalty as Penalty;
      return { ...c, step: "decided", penalty: p, decidedBy: actor.id, decidedAt: at, log: log(`Decision: ${PENALTY_LABEL[p]}`) };
    }
    case "appeal": return { ...c, step: "appealed", log: log("Appeal lodged") };
    case "appeal_allowed": return { ...c, step: "closed", penalty: "dropped", log: log("Appeal allowed; penalty set aside") };
    case "appeal_dismissed": return { ...c, step: "decided", decidedAt: c.decidedAt, log: log("Appeal dismissed") };
  }
}

/** Removal or dismissal takes effect once the appeal period has passed with no appeal pending. */
export function separationDue(c: DisciplineCase, now = new Date()): boolean {
  return c.step === "decided" && !!c.penalty && SEPARATING.includes(c.penalty) && !!c.decidedAt &&
    now.getTime() > Date.parse(c.decidedAt) + DISCIPLINE.appealDays * 86_400_000;
}

/** The office head may suspend office staff below them; the state may suspend anyone. Only pending a major charge. */
export function canSuspend(users: User[], actor: User, officer: User): boolean {
  if (!onDuty(actor) || actor.id === officer.id || !officer.active || !officer.reportsTo) return false;
  if (actor.role === "state_admin") return true;
  return actor.role === "rto" && isAbove(users, actor, officer.id);
}

export function suspend(users: User[], actor: User, officer: User, note: string, majorCase: DisciplineCase | undefined, now = new Date()): Suspension {
  if (!canSuspend(users, actor, officer)) throw new RuleError("Only the office head, for their own staff, or the state can suspend.");
  if (suspensionActive(officer.suspension ?? null, now)) throw new RuleError("Already suspended.");
  if (!majorCase || majorCase.officerId !== officer.id || majorCase.severity !== "major" || ["closed", "separated"].includes(majorCase.step)) {
    throw new RuleError("Suspension is only pending a major charge. Issue the charge memo first.");
  }
  return { at: now.toISOString(), by: actor.id, reason: reason(note), caseId: majorCase.id,
    reviewBy: new Date(now.getTime() + DISCIPLINE.suspensionReviewDays * 86_400_000).toISOString() };
}

/** Revoke, or extend for another review period. Only the suspending authority or someone above. */
export function reviewSuspension(users: User[], actor: User, officer: User, extend: boolean, note: string, now = new Date()): Suspension | null {
  const s = officer.suspension;
  if (!s || !suspensionActive(s, now)) throw new RuleError("Not suspended.");
  const by = users.find((u) => u.id === s.by);
  if (!onDuty(actor) || !(actor.id === s.by || (by && isAbove(users, actor, by.id)) || actor.role === "state_admin")) throw new RuleError("Only the suspending authority or above can review.");
  reason(note);
  return extend ? { ...s, reviewBy: new Date(now.getTime() + DISCIPLINE.suspensionReviewDays * 86_400_000).toISOString() } : null;
}
