/**
 * The 360° view: one anonymised dataset (file numbers, never applicants' details) and the
 * calculations the dashboard runs on it as the viewer drills down. Pure functions, so the
 * same code runs on the server and in the browser.
 */

export const DAY = 86_400_000;
export const WEEK = 7 * DAY;

export type FactStatus = "open" | "waiting" | "approved" | "rejected" | "withdrawn";

export interface Fact {
  no: string;
  office: string;
  service: string;
  category: string;
  status: FactStatus;
  /** Desk the file is at, when open. */
  stage: string | null;
  assignee: string | null;
  submitted: number;
  decided: number | null;
  /** Open and past the time limit of its current stage. */
  late: boolean;
  lateDays: number;
  /** For decided files: within the citizen charter time, excluding time with the applicant. */
  onTime: boolean | null;
  days: number | null;
  /** Open applicant escalation: 0 office head, 1 Transport Commissioner, 2 vigilance. */
  esc: number | null;
  outage: boolean;
  attention: boolean;
}

export interface StageEvent { actor: string; at: number; breached: boolean; office: string; category: string }

export interface Dataset {
  now: number;
  root: Node;
  regions: { id: string; name: string; kind: string; parentId: string | null }[];
  offices: { code: string; name: string; regionId: string }[];
  officers: { id: string; name: string; office: string | null; post: string; role: string; suspended: boolean; reportsTo: string | null }[];
  categories: { id: string; label: string }[];
  services: { slug: string; name: string; category: string }[];
  facts: Fact[];
  events: StageEvent[];
  complaints: { office: string; category: string; officer: string | null; status: string }[];
}

export type Node = { type: "region" | "office" | "officer"; id: string };
export interface Selection { node: Node; category: string | null; stage: string | null; days: number }

export const STAGE_LABEL: Record<string, string> = { clerk: "Clerk desk", inspector: "Inspection", approver: "Approval (ARTO)", rto: "Office head" };
export const ESC_LABEL = ["Office head", "Transport Commissioner", "Vigilance cell"];

/** Offices inside a region, at any depth. */
export function officesIn(d: Dataset, regionId: string): string[] {
  const ids = new Set([regionId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const r of d.regions) if (r.parentId && ids.has(r.parentId) && !ids.has(r.id)) { ids.add(r.id); grew = true; }
  }
  return d.offices.filter((o) => ids.has(o.regionId)).map((o) => o.code);
}

export function officeOf(d: Dataset, node: Node): string | null {
  if (node.type === "office") return node.id;
  if (node.type === "officer") return d.officers.find((o) => o.id === node.id)?.office ?? null;
  return null;
}

/** Path from the root down to the node, for the breadcrumb. */
export function pathTo(d: Dataset, node: Node): (Node & { label: string })[] {
  const out: (Node & { label: string })[] = [];
  const regionChain = (id: string | null) => {
    const chain: (Node & { label: string })[] = [];
    for (let r = d.regions.find((x) => x.id === id); r; r = d.regions.find((x) => x.id === r!.parentId)) {
      chain.unshift({ type: "region", id: r.id, label: `${r.name}${r.kind === "state" ? "" : ` (${r.kind})`}` });
      if (d.root.type === "region" && r.id === d.root.id) break;
    }
    return chain;
  };
  const office = officeOf(d, node);
  if (node.type === "region") out.push(...regionChain(node.id));
  else if (office) {
    if (d.root.type === "region") out.push(...regionChain(d.offices.find((o) => o.code === office)?.regionId ?? null));
    const o = d.offices.find((x) => x.code === office);
    out.push({ type: "office", id: office, label: `${office} ${o?.name ?? ""}`.trim() });
    if (node.type === "officer") out.push({ ...node, label: d.officers.find((x) => x.id === node.id)?.name ?? node.id });
  }
  return out;
}

const inNode = (d: Dataset, node: Node) => {
  if (node.type === "office") return (f: { office: string }) => f.office === node.id;
  if (node.type === "officer") return (f: { office: string }) => f.office === officeOf(d, node);
  const set = new Set(officesIn(d, node.id));
  return (f: { office: string }) => set.has(f.office);
};

/** Facts inside the selection. The officer filter applies to open files they hold. */
export function select(d: Dataset, s: Selection, ignore: ("category" | "stage" | "officer")[] = []): Fact[] {
  const where = inNode(d, s.node);
  return d.facts.filter((f) => where(f)
    && (ignore.includes("category") || !s.category || f.category === s.category)
    && (ignore.includes("stage") || !s.stage || f.stage === s.stage)
    && (ignore.includes("officer") || s.node.type !== "officer" || f.assignee === s.node.id));
}

export interface Measures { open: number; late: number; waiting: number; decided: number; onTimePct: number | null; avgDays: number | null; received: number; escalated: number; attention: number }

export function measure(facts: Fact[], days: number, now: number): Measures {
  const from = now - days * DAY;
  const open = facts.filter((f) => f.status === "open");
  const decided = facts.filter((f) => f.decided !== null && f.decided >= from && (f.status === "approved" || f.status === "rejected"));
  const timed = decided.filter((f) => f.onTime !== null);
  return {
    open: open.length,
    late: open.filter((f) => f.late).length,
    waiting: facts.filter((f) => f.status === "waiting").length,
    decided: decided.length,
    onTimePct: timed.length ? Math.round((timed.filter((f) => f.onTime).length / timed.length) * 100) : null,
    avgDays: decided.length ? Math.round((decided.reduce((n, f) => n + (f.days ?? 0), 0) / decided.length) * 10) / 10 : null,
    received: facts.filter((f) => f.submitted >= from).length,
    escalated: open.filter((f) => f.esc !== null).length,
    attention: open.filter((f) => f.attention).length,
  };
}

export interface Child { node: Node | null; label: string; sub: string; m: Measures }

/** What the region chart shows one level down. Single-child levels are skipped. */
export function childrenOf(d: Dataset, s: Selection): Child[] {
  const facts = select(d, s, ["officer"]);
  const now = d.now;
  if (s.node.type === "region") {
    let parent = s.node.id;
    for (;;) {
      const regions = d.regions.filter((r) => r.parentId === parent && officesIn(d, r.id).length);
      const offices = d.offices.filter((o) => o.regionId === parent);
      if (regions.length === 1 && offices.length === 0) { parent = regions[0]!.id; continue; }
      return [
        ...regions.map((r) => {
          const set = new Set(officesIn(d, r.id));
          return { node: { type: "region" as const, id: r.id }, label: r.name, sub: `${r.kind} · ${set.size} office${set.size === 1 ? "" : "s"}`,
            m: measure(facts.filter((f) => set.has(f.office)), s.days, now) };
        }),
        ...offices.map((o) => ({ node: { type: "office" as const, id: o.code }, label: `${o.code} ${o.name}`, sub: "office",
          m: measure(facts.filter((f) => f.office === o.code), s.days, now) })),
      ];
    }
  }
  const office = officeOf(d, s.node)!;
  const staff = d.officers.filter((o) => o.office === office && STAGE_LABEL[o.role] && o.role !== "rto");
  const here = facts.filter((f) => f.office === office);
  return [
    ...staff.map((o) => ({ node: { type: "officer" as const, id: o.id }, label: o.name, sub: `${STAGE_LABEL[o.role]}${o.suspended ? " · suspended" : ""}`,
      m: measure(here.filter((f) => f.assignee === o.id), s.days, now) })),
    { node: null, label: "Not taken yet", sub: "in the desk queue", m: measure(here.filter((f) => f.status === "open" && !f.assignee), s.days, now) },
  ];
}

/** Weekly received and decided, oldest first, ending this week. */
export function weekly(facts: Fact[], weeks: number, now: number) {
  const end = now;
  return Array.from({ length: weeks }, (_, i) => {
    const to = end - (weeks - 1 - i) * WEEK;
    const from = to - WEEK;
    return {
      from, to,
      received: facts.filter((f) => f.submitted >= from && f.submitted < to).length,
      decided: facts.filter((f) => f.decided !== null && f.decided >= from && f.decided < to && (f.status === "approved" || f.status === "rejected")).length,
    };
  });
}

/** Open files at the end of each week: received by then and not yet decided or withdrawn by then. */
export function backlog(facts: Fact[], weeks: number, now: number) {
  return Array.from({ length: weeks }, (_, i) => {
    const t = now - (weeks - 1 - i) * WEEK;
    return { at: t, open: facts.filter((f) => f.submitted <= t && f.status !== "withdrawn" && (f.decided === null || f.decided > t)).length };
  });
}

/**
 * Straight-line forecast of the backlog from the last eight weeks of intake and clearance.
 * The band widens with the typical week-to-week variation (about 80% of outcomes, if weeks are alike).
 * A guide for planning, not a promise.
 */
export function forecast(facts: Fact[], now: number, ahead = 4) {
  const hist = weekly(facts, 8, now);
  const net = hist.map((w) => w.received - w.decided);
  const mean = net.reduce((a, b) => a + b, 0) / net.length;
  // Spread from the median absolute deviation, so a one-off batch does not swamp the band.
  const median = (xs: number[]) => { const v = [...xs].sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2; };
  const centre = median(net);
  const sd = Math.max(1, 1.4826 * median(net.map((x) => Math.abs(x - centre))));
  const start = backlog(facts, 1, now)[0]!.open;
  const points = Array.from({ length: ahead }, (_, i) => {
    const k = i + 1;
    const mid = Math.max(0, start + mean * k);
    const spread = 1.28 * sd * Math.sqrt(k);
    return { at: now + k * WEEK, open: Math.round(mid), low: Math.max(0, Math.round(mid - spread)), high: Math.round(mid + spread) };
  });
  const intake = hist.reduce((n, w) => n + w.received, 0) / hist.length;
  const clearance = hist.reduce((n, w) => n + w.decided, 0) / hist.length;
  // Weeks to clear the present backlog if intake and clearance stay as they are.
  const weeksToClear = clearance > intake && start > 0 ? Math.ceil(start / (clearance - intake)) : start === 0 ? 0 : null;
  return { start, points, intake: Math.round(intake * 10) / 10, clearance: Math.round(clearance * 10) / 10, weeksToClear };
}

export interface OfficerRow {
  id: string; name: string; office: string; desk: string; held: number; lateHeld: number; oldestDays: number;
  handled: number; latePct: number | null; suspended: boolean; bottleneck: boolean;
}

/** Officers in the selection, the ones holding most late files first. */
export function officerRows(d: Dataset, s: Selection): OfficerRow[] {
  const where = inNode(d, s.node);
  const from = d.now - s.days * DAY;
  const open = select(d, s, ["officer"]).filter((f) => f.status === "open");
  const rows: OfficerRow[] = d.officers
    .filter((o) => o.office && STAGE_LABEL[o.role] && o.role !== "rto" && where({ office: o.office })
      && (s.node.type !== "officer" || o.id === s.node.id) && (!s.stage || o.role === s.stage))
    .map((o) => {
      const held = open.filter((f) => f.assignee === o.id);
      const ev = d.events.filter((e) => e.actor === o.id && e.at >= from && (!s.category || e.category === s.category));
      const lateHeld = held.filter((f) => f.late).length;
      const latePct = ev.length ? Math.round((ev.filter((e) => e.breached).length / ev.length) * 100) : null;
      return {
        id: o.id, name: o.name, office: o.office!, desk: STAGE_LABEL[o.role]!, held: held.length, lateHeld,
        oldestDays: held.length ? Math.floor(Math.max(...held.map((f) => d.now - f.submitted)) / DAY) : 0,
        handled: ev.length, latePct, suspended: o.suspended, bottleneck: false,
      };
    });
  // A bottleneck stands out from peers: three or more late files held, or a late rate well above the median.
  const rates = rows.filter((r) => r.latePct !== null && r.handled >= 5).map((r) => r.latePct!).sort((a, b) => a - b);
  const median = rates.length ? rates[rates.length >> 1]! : 0;
  for (const r of rows) r.bottleneck = r.lateHeld >= 3 || (r.latePct !== null && r.handled >= 5 && r.latePct >= Math.max(30, median + 20));
  return rows
    .sort((a, b) => b.lateHeld - a.lateHeld || (b.latePct ?? 0) - (a.latePct ?? 0) || b.held - a.held);
}

/** Open files per desk, for the stage bottleneck chart. */
export function byStage(facts: Fact[]) {
  const open = facts.filter((f) => f.status === "open" && f.stage);
  return Object.keys(STAGE_LABEL).filter((r) => r !== "rto").map((role) => ({
    id: role, label: STAGE_LABEL[role]!, open: open.filter((f) => f.stage === role).length, late: open.filter((f) => f.stage === role && f.late).length,
  }));
}

export function byCategory(d: Dataset, facts: Fact[], days: number) {
  return d.categories.map((c) => ({ id: c.id, label: c.label, m: measure(facts.filter((f) => f.category === c.id), days, d.now) }));
}

/** Tickets (complaints) and incidents (escalations, outages) in the selection. */
export function incidents(d: Dataset, s: Selection, facts: Fact[]) {
  const where = inNode(d, s.node);
  const complaints = d.complaints.filter((c) => where(c) && (!s.category || c.category === s.category)
    && (s.node.type !== "officer" || c.officer === s.node.id));
  const open = facts.filter((f) => f.status === "open");
  return {
    complaints: { open: complaints.filter((c) => c.status === "open").length, confirmed: complaints.filter((c) => c.status === "confirmed").length,
      dismissed: complaints.filter((c) => c.status === "dismissed").length },
    escalations: ESC_LABEL.map((label, level) => ({ label, count: open.filter((f) => f.esc === level).length })),
    outages: open.filter((f) => f.outage).length,
  };
}
