import { RuleError, type Role, type User } from "./types.ts";

/**
 * Platform configuration: regions, offices, time limits, posts, reporting lines and the
 * "who is responsible" list. Every change is a proposal that a second platform administrator
 * approves. Nothing is deleted: regions, offices and leader entries are archived with a full
 * snapshot, and can be restored the same way.
 */

export type RegionKind = "state" | "district" | "city" | "town" | "village";
export const REGION_KINDS: RegionKind[] = ["state", "district", "city", "town", "village"];
/** What each kind may sit under. */
const PARENT: Record<RegionKind, RegionKind[]> = {
  state: [], district: ["state"], city: ["district"], town: ["district"], village: ["district", "town"],
};

export interface ArchiveRecord {
  at: string;
  proposalId: string;
  reason: string;
  proposedBy: string;
  approvedBy: string;
  /** Everything about the item and what was moved, as it was at archiving. */
  snapshot: Record<string, unknown>;
}

export interface Region {
  id: string; name: string; kind: RegionKind; parentId: string | null;
  status: "active" | "archived"; archived: ArchiveRecord | null;
}

export interface Office {
  code: string; name: string; regionId: string; registeredAt: string;
  status: "active" | "archived"; archived: ArchiveRecord | null;
}

/** An entry in the "who is responsible" list. Names, designations and contacts start empty. */
export type LeaderLevel = "union" | "state" | "district" | "local";
export const LEVEL_LABEL: Record<LeaderLevel, string> = { union: "Union", state: "State", district: "District", local: "Local body" };
export interface Leader {
  id: string; level: LeaderLevel; regionId: string | null;
  name: string | null; designation: string | null; email: string | null;
  /** Official page the entry was taken from, and when it was last checked. */
  source: string | null; checkedOn: string | null;
  status: "active" | "archived"; archived: ArchiveRecord | null;
}

export type Change =
  | { kind: "sla"; service: string; days: number[] }
  | { kind: "reports_to"; officer: string; to: string }
  | { kind: "post"; officer: string; post: string }
  | { kind: "designation_add"; name: string }
  | { kind: "region_add"; name: string; type: RegionKind; parentId: string }
  | { kind: "region_rename"; id: string; name: string }
  | { kind: "region_archive"; id: string }
  | { kind: "region_restore"; id: string }
  | { kind: "office_register"; code: string; name: string; regionId: string }
  | { kind: "office_update"; code: string; name: string; regionId: string }
  | { kind: "office_archive"; code: string; transferTo: string | null }
  | { kind: "office_restore"; code: string }
  | { kind: "leader_add"; level: LeaderLevel; regionId: string | null }
  | { kind: "leader_set"; id: string; name: string | null; designation: string | null; email: string | null; source: string | null }
  | { kind: "leader_archive"; id: string }
  | { kind: "leader_restore"; id: string };

export interface Proposal {
  id: string;
  change: Change;
  summary: string;
  reason: string;
  /** The affected records as they were when proposed; approval is refused if they changed since. */
  before: string;
  proposedBy: string;
  proposedAt: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
}

export const isPlatformAdmin = (u: User | undefined): u is User => !!u?.active && u.role === "platform_admin";

/** Which record a change touches; only one pending proposal per record. */
export function targetOf(c: Change): string {
  switch (c.kind) {
    case "sla": return `sla:${c.service}`;
    case "reports_to": case "post": return `staff:${c.officer}`;
    case "designation_add": return `designation:${c.name.toLowerCase()}`;
    case "region_add": return `region-new:${c.parentId}:${c.name.toLowerCase()}`;
    case "region_rename": case "region_archive": case "region_restore": return `region:${c.id}`;
    case "office_register": case "office_update": case "office_archive": case "office_restore": return `office:${c.code}`;
    case "leader_add": return `leader-new:${c.level}:${c.regionId}`;
    case "leader_set": case "leader_archive": case "leader_restore": return `leader:${c.id}`;
  }
}

export const cleanText = (v: string, min: number, max: number, what: string) => {
  const s = v.trim().replace(/\s+/g, " ");
  if (s.length < min || s.length > max) throw new RuleError(`${what}: ${min} to ${max} characters.`);
  return s;
};

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;

/** Field checks that need no stored data. Checks against stored data happen when applying. */
export function normalise(c: Change): Change {
  switch (c.kind) {
    case "sla":
      if (!c.days.length || c.days.some((d) => !Number.isInteger(d) || d < 1 || d > 60)) throw new RuleError("Each stage takes 1 to 60 days.");
      return c;
    case "post": return { ...c, post: cleanText(c.post, 3, 80, "Designation") };
    case "designation_add": return { ...c, name: cleanText(c.name, 3, 80, "Designation") };
    case "region_add":
      if (!REGION_KINDS.includes(c.type) || c.type === "state") throw new RuleError("Pick district, city, town or village.");
      return { ...c, name: cleanText(c.name, 2, 80, "Name") };
    case "region_rename": return { ...c, name: cleanText(c.name, 2, 80, "Name") };
    case "office_register": case "office_update":
      if (!/^[A-Z]{2}[0-9]{1,4}$/.test(c.code)) throw new RuleError("Office code: state letters and digits, like TN41.");
      return { ...c, name: cleanText(c.name, 3, 80, "Office name") };
    case "leader_set": {
      const opt = (v: string | null, max: number, what: string) => (v && v.trim() ? cleanText(v, 2, max, what) : null);
      const email = opt(c.email, 120, "Email");
      if (email && !EMAIL.test(email)) throw new RuleError("Enter a valid email address, or leave it empty.");
      const source = opt(c.source, 300, "Source");
      if (source && !/^https:\/\/[^\s]+$/.test(source)) throw new RuleError("The source must be an https link to an official page.");
      return { ...c, name: opt(c.name, 120, "Name"), designation: opt(c.designation, 120, "Designation"), email, source };
    }
    default: return c;
  }
}

export function canParent(kind: RegionKind, parent: Region | undefined): boolean {
  return !!parent && parent.status === "active" && PARENT[kind].includes(parent.kind);
}

/** Staff roles shown in the organisation and open to post and reporting changes. */
/**
 * Reporting lines are frozen: attention notes and applicant escalations climb them, and
 * discipline follows them, so they change only through a release, not the console.
 */
export const REPORTING_LINES_FROZEN = true;

export const STAFF_ROLES: Role[] = ["clerk", "inspector", "approver", "rto", "hr", "vigilance", "state_admin"];
