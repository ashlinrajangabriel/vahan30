import { RuleError, type Application, type User } from "./types.ts";

/**
 * Attention notes: how an elected or senior leader asks for a backlog to be cleared.
 *
 * Modelled on the DoPT instructions for official dealings with MPs and MLAs: a letter is
 * acknowledged within 15 days and answered within 15 days of the acknowledgement, at an
 * appropriate level. Here the answer is an action taken report.
 *
 * Safeguards, so attention never becomes interference:
 * - A note goes to the head of an office (RTO) or the Transport Commissioner, never to a clerk
 *   or inspector, and always along the reporting lines.
 * - It asks for timely disposal of the files listed. It cannot decide, assign or reassign a file,
 *   and the leader never sees applicants' personal details or documents.
 * - Every note, reply and escalation is recorded and visible to the vigilance cell.
 */

export const ACK_DAYS = 15;
export const REPLY_DAYS = 15;
const DAY = 86_400_000;
export const LEADER_ROLES = ["leader"] as const;
/** Who may see the 360° view. The office head sees their own office only. */
export const INSIGHT_ROLES = ["leader", "state_admin", "vigilance", "rto"] as const;

export type AttentionStatus = "open" | "acknowledged" | "answered" | "closed";

export interface AttentionNote {
  id: string;
  raisedBy: string;
  raisedAt: string;
  /** Office head or Transport Commissioner the note is addressed to. */
  to: string;
  /** Scope of the note, for showing it against the right part of the dashboard. */
  office: string | null;
  region: string | null;
  category: string | null;
  /** Late files at the time of writing, by number only. */
  files: string[];
  text: string;
  ackDue: string;
  replyDue: string | null;
  status: AttentionStatus;
  log: { at: string; by: string; what: string; note: string }[];
}

export const isLeader = (u: User | undefined) => !!u && u.active && u.role === "leader";

export function canSeeInsights(u: User | undefined): boolean {
  return !!u && u.active && (INSIGHT_ROLES as readonly string[]).includes(u.role) && !u.suspension;
}

/** The officer a note about this office goes to: its head, or the state head when the post is empty. */
export function addresseeFor(users: User[], office: string | null): User {
  const onDuty = (u: User) => u.active && !u.suspension;
  const head = office ? users.find((u) => u.role === "rto" && u.office === office && onDuty(u)) : undefined;
  const state = users.find((u) => u.role === "state_admin" && onDuty(u));
  const to = head ?? state;
  if (!to) throw new RuleError("Nobody holds the post this note should go to.");
  return to;
}

export function cleanNote(text: string): string {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 800);
  if (t.length < 10) throw new RuleError("Write what you are asking for, in a sentence or two.");
  return t;
}

export function raiseNote(notes: AttentionNote[], leader: User, to: User,
  scope: { office: string | null; region: string | null; category: string | null; files: string[] }, text: string, now = new Date()): AttentionNote {
  if (!isLeader(leader)) throw new RuleError("Only a leader can send an attention note.");
  if (!["rto", "state_admin"].includes(to.role)) throw new RuleError("Notes go to the office head or the Transport Commissioner.");
  const open = notes.find((n) => n.raisedBy === leader.id && n.status !== "closed" && n.office === scope.office
    && n.region === scope.region && n.category === scope.category);
  if (open) throw new RuleError(`Note ${open.id} on this already awaits a reply.`);
  const body = cleanNote(text);
  return {
    id: `AN${notes.length + 1}`, raisedBy: leader.id, raisedAt: now.toISOString(), to: to.id, ...scope,
    files: scope.files.slice(0, 50), text: body,
    ackDue: new Date(now.getTime() + ACK_DAYS * DAY).toISOString(), replyDue: null, status: "open",
    log: [{ at: now.toISOString(), by: leader.id, what: "Note sent", note: body }],
  };
}

export type NoteEvent = "acknowledge" | "reply" | "close" | "escalate";

/** Who may record which step. */
export function allowedEvents(n: AttentionNote, actor: User): NoteEvent[] {
  if (!actor.active || actor.suspension) return [];
  if (actor.id === n.to) return n.status === "open" ? ["acknowledge", "reply"] : n.status === "acknowledged" ? ["reply"] : [];
  if (actor.id === n.raisedBy && isLeader(actor)) {
    if (n.status === "closed") return [];
    return n.status === "answered" ? ["close", "escalate"] : overdue(n) ? ["escalate", "close"] : ["close"];
  }
  return [];
}

export function overdue(n: AttentionNote, now = new Date()): boolean {
  if (n.status === "open") return Date.parse(n.ackDue) < now.getTime();
  if (n.status === "acknowledged") return !!n.replyDue && Date.parse(n.replyDue) < now.getTime();
  return false;
}

/**
 * Applies a step. Escalation moves the note to whom the addressee reports to, with fresh time limits;
 * it climbs the reporting lines, which is why those lines are frozen while notes depend on them.
 */
export function noteStep(n: AttentionNote, actor: User, event: NoteEvent, note: string, users: User[], now = new Date()): AttentionNote {
  if (!allowedEvents(n, actor).includes(event)) throw new RuleError("That step is not yours to take on this note.");
  const at = now.toISOString();
  const text = note.replace(/\s+/g, " ").trim().slice(0, 800);
  const log = (what: string) => [...n.log, { at, by: actor.id, what, note: text }];
  switch (event) {
    case "acknowledge":
      return { ...n, status: "acknowledged", replyDue: new Date(now.getTime() + REPLY_DAYS * DAY).toISOString(), log: log("Acknowledged") };
    case "reply":
      if (text.length < 20) throw new RuleError("The action taken report must say what was done and by when the rest will be cleared.");
      return { ...n, status: "answered", log: log("Action taken report") };
    case "close":
      return { ...n, status: "closed", log: log("Closed by the leader") };
    case "escalate": {
      const current = users.find((u) => u.id === n.to);
      const up = users.find((u) => u.id === current?.reportsTo && u.active && !u.suspension);
      if (!up) throw new RuleError("This note is already with the head of the department; take it up in the review meeting.");
      if (text.length < 10) throw new RuleError("Say why the note is escalated.");
      return { ...n, to: up.id, status: "open", ackDue: new Date(now.getTime() + ACK_DAYS * DAY).toISOString(), replyDue: null,
        log: log(`Escalated to ${up.name}`) };
    }
  }
}

/** Files on an open note get special attention in the office queue. */
export function underAttention(notes: AttentionNote[], app: Application): AttentionNote | undefined {
  return notes.find((n) => n.status !== "closed" && n.files.includes(app.no));
}
