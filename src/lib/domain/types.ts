export type Role =
  | "citizen" | "dealer" | "clerk" | "inspector" | "approver"
  | "rto" | "vigilance" | "hr" | "state_admin";

export interface User {
  id: string;
  name: string;
  role: Role;
  office: string | null;
  active: boolean;
}

export type ApplicationStatus = "in_progress" | "with_applicant" | "approved" | "rejected";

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
  version: number;
}

export interface Service {
  slug: string;
  name: Record<string, string>;
  summary: Record<string, string>;
  category: "rc" | "loan";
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
