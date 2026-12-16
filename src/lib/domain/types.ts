import type { Suspension } from "./discipline.ts";
import type { Escalation } from "./escalation.ts";
import type { Check, IdentityKind } from "./requirements.ts";

export type Role =
  | "citizen" | "dealer" | "clerk" | "inspector" | "approver"
  | "rto" | "vigilance" | "hr" | "state_admin" | "financier" | "checkpost" | "platform_admin" | "leader";

export interface User {
  id: string;
  name: string;
  role: Role;
  office: string | null;
  active: boolean;
  profile?: Profile;
  /** Staff: the post held and the officer they report to. */
  post?: string;
  reportsTo?: string | null;
  /** Staff under suspension cannot act on files. */
  suspension?: Suspension | null;
  /** Background sample staff of other offices: in the figures, not in the demo user list. */
  sample?: boolean;
  /** Leaders: the region whose figures they oversee. */
  scope?: string | null;
}

/** Contact details an applicant keeps up to date. Identity fields come from the register. */
export interface Profile {
  mobile: string;
  email: string;
  address: string;
  alerts: { sms: boolean; email: boolean };
  identity: IdentityKind;
  /** Visa and FRRO registration end date, for foreign residents. */
  visaUntil: string | null;
  nationality: string | null;
  /** Sessions issued before this time are no longer accepted ("sign out everywhere"). */
  sessionsValidAfter: number;
}

export type ApplicationStatus = "in_progress" | "with_applicant" | "approved" | "rejected" | "withdrawn";

export interface StageRecord {
  role: Role;
  action: "forward" | "return" | "reject" | "resubmit";
  actorId: string;
  startedAt: string;
  endedAt: string;
  breached: boolean;
  /** True when a recorded system outage affected the stage; never counted against staff. */
  excused: boolean;
}

export interface Application {
  no: string;
  service: string;
  applicantId: string;
  vehicle: string;
  office: string;
  status: ApplicationStatus;
  stageIndex: number;
  assigneeId: string | null;
  stageStartedAt: string;
  submittedAt: string;
  note: string | null;
  /** Set by the registering authority when a system outage affects the current stage. */
  outage: string | null;
  history: StageRecord[];
  /** What was verified, asked for and waived when the request was made. */
  checks: Check[];
  /** Online confirmations from other people; staff cannot act until all are given. */
  /** Answers and new values the applicant asked for, applied to the register on approval. */
  request: Record<string, string>;
  escalations: Escalation[];
  /** Items the officer asked the applicant to correct on the last return. */
  returnItems: string[];
  /** Applicant-supplied items an officer has verified, with who verified them. */
  verified: Record<string, string>;
  consents: { userId: string; party: "financier" | "buyer"; givenAt: string | null }[];
  version: number;
}

export interface Service {
  slug: string;
  name: Record<string, string>;
  summary: Record<string, string>;
  category: "rc" | "loan" | "new" | "licence";
  /** What the request is about: a registered vehicle, a dealer's new vehicle, one from another state, or a licence. */
  subject: "vehicle" | "new_vehicle" | "other_state" | "licence";
  /** Who may apply. */
  audience: Role[];
  icon: string;
  forms: string[];
  rule: string;
  fee: string;
  documents: string[];
  stages: { role: Role; slaDays: number }[];
  applyWithin?: string;
}

export interface Complaint {
  id: string;
  /** Null when no officer had handled the file yet. */
  officerId: string | null;
  applicationNo: string;
  raisedBy: string;
  text: string;
  status: "open" | "confirmed" | "dismissed";
  decidedBy: string | null;
  finding: string | null;
}

export class RuleError extends Error {}
