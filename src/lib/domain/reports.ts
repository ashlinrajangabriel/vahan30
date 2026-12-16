import type { Receipt } from "./dues.ts";
import type { Application, Complaint, Service, User } from "./types.ts";

const DAY = 86_400_000;
const decided = (a: Application) => a.status === "approved" || a.status === "rejected";
const decidedAt = (a: Application) => a.history.findLast((h) => h.action === "forward" || h.action === "reject")?.endedAt ?? null;
const inRange = (iso: string, from: Date, to: Date) => { const t = Date.parse(iso); return t >= from.getTime() && t < to.getTime(); };

export interface Period { from: Date; to: Date }

/** A period ending now, in days. */
export const lastDays = (days: number, now = new Date()): Period => ({ from: new Date(now.getTime() - days * DAY), to: now });

/** Per service: received, decided, pending, and how many were decided within the citizen charter time. */
export function serviceReport(apps: Application[], services: Service[], p: Period) {
  return services.map((s) => {
    const mine = apps.filter((a) => a.service === s.slug);
    const received = mine.filter((a) => inRange(a.submittedAt, p.from, p.to));
    const done = mine.filter((a) => decided(a) && decidedAt(a) && inRange(decidedAt(a)!, p.from, p.to));
    const charterDays = s.stages.reduce((n, st) => n + st.slaDays, 0);
    const onTime = done.filter((a) => (Date.parse(decidedAt(a)!) - Date.parse(a.submittedAt)) / DAY <= charterDays + returnedDays(a));
    const days = done.map((a) => (Date.parse(decidedAt(a)!) - Date.parse(a.submittedAt)) / DAY);
    return {
      service: s.slug, name: s.name.en ?? s.slug, received: received.length,
      approved: done.filter((a) => a.status === "approved").length, rejected: done.filter((a) => a.status === "rejected").length,
      withdrawn: mine.filter((a) => a.status === "withdrawn" && inRange(a.submittedAt, p.from, p.to)).length,
      pending: mine.filter((a) => a.status === "in_progress").length,
      withApplicant: mine.filter((a) => a.status === "with_applicant").length,
      onTimePercent: done.length ? Math.round((onTime.length / done.length) * 100) : null,
      averageDays: days.length ? Math.round((days.reduce((x, y) => x + y, 0) / days.length) * 10) / 10 : null,
      charterDays,
    };
  }).filter((r) => r.received || r.approved || r.rejected || r.pending || r.withApplicant);
}

/** Time the file spent with the applicant does not count against the office. */
function returnedDays(a: Application): number {
  let total = 0;
  a.history.forEach((h, i) => {
    if (h.action !== "return") return;
    const back = a.history.slice(i + 1).find((x) => x.action === "resubmit");
    if (back) total += (Date.parse(back.endedAt) - Date.parse(h.endedAt)) / DAY;
  });
  return total;
}

/** Per officer: stages handled, late, returned, files held, confirmed complaints. Outage-excused stages are left out. */
export function officerReport(apps: Application[], complaints: Complaint[], staff: User[], p: Period) {
  const stages = apps.flatMap((a) => a.history.map((h) => ({ ...h, app: a })));
  return staff.map((u) => {
    const mine = stages.filter((h) => h.actorId === u.id && h.action !== "resubmit" && inRange(h.endedAt, p.from, p.to));
    const counted = mine.filter((h) => !h.excused);
    const late = counted.filter((h) => h.breached).length;
    return {
      id: u.id, name: u.name, post: u.post ?? u.role, reportsTo: u.reportsTo ?? null,
      handled: mine.length, late, latePercent: counted.length ? Math.round((late / counted.length) * 100) : null,
      returned: mine.filter((h) => h.action === "return").length, rejected: mine.filter((h) => h.action === "reject").length,
      held: apps.filter((a) => a.assigneeId === u.id && a.status === "in_progress").length,
      complaints: complaints.filter((c) => c.officerId === u.id && c.status === "confirmed").length,
    };
  });
}

/** Open files by age, so the oldest get attention first. */
export function ageing(apps: Application[], now = new Date()) {
  const open = apps.filter((a) => a.status === "in_progress");
  const age = (a: Application) => (now.getTime() - Date.parse(a.submittedAt)) / DAY;
  return [
    { band: "Up to 7 days", count: open.filter((a) => age(a) <= 7).length },
    { band: "8 to 15 days", count: open.filter((a) => age(a) > 7 && age(a) <= 15).length },
    { band: "16 to 30 days", count: open.filter((a) => age(a) > 15 && age(a) <= 30).length },
    { band: "Over 30 days", count: open.filter((a) => age(a) > 30).length },
  ];
}

export function collections(receipts: Receipt[], p: Period) {
  const inside = receipts.filter((r) => inRange(r.paidAt, p.from, p.to));
  return (["tax", "challan", "toll"] as const).map((kind) => {
    const rows = inside.filter((r) => r.kind === kind);
    return { kind, payments: rows.length, amount: rows.reduce((n, r) => n + r.amount, 0) };
  });
}

/** CSV with every cell quoted; cells that a spreadsheet would run as a formula are made plain text. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  const keys = Object.keys(rows[0]!);
  return [keys.map(cell).join(","), ...rows.map((r) => keys.map((k) => cell(r[k])).join(","))].join("\r\n") + "\r\n";
}
