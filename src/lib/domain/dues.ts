/** Road tax, traffic challans and toll dues held against a vehicle, and what they block. */
import policy from "../../../data/reference/dues-policy.json" with { type: "json" };
import type { Check, VehicleRecord } from "./requirements.ts";

export interface Challan {
  no: string;
  regNo: string;
  offence: string;
  amount: number;
  issuedAt: string;
  /** "court" means it was sent to a court or Lok Adalat and cannot be paid online. */
  status: "pending" | "court" | "paid";
  /** The owner's grounds, when they contested it; contesting sends it to the virtual court. */
  contested?: string;
}

export interface TollDue {
  id: string;
  regNo: string;
  plaza: string;
  amount: number;
  since: string;
  paid: boolean;
}

export interface Receipt {
  no: string;
  regNo: string;
  kind: "tax" | "challan" | "toll";
  ref: string;
  amount: number;
  paidAt: string;
  by: string;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const DAY = 86_400_000;

/** What tax is due now. Private vehicles pay once for life; transport vehicles each quarter. */
export function taxStatus(v: VehicleRecord, now = new Date()): { mode: "lifetime" | "quarterly"; due: boolean; amount: number; penalty: number; until: string; note: string } {
  const rule = policy.tax[v.use];
  const lapsed = new Date(v.taxUntil) < now;
  if (rule.mode === "lifetime") {
    return { mode: "lifetime", due: lapsed, amount: 0, penalty: 0, until: v.taxUntil, note: lapsed ? "Lifetime tax shows as unpaid. Contact the office to correct the record." : rule.note };
  }
  // A quarter can be paid from 15 days before it starts.
  const due = new Date(v.taxUntil).getTime() - 15 * DAY <= now.getTime();
  const amount = "amount" in rule ? rule.amount : 0;
  // Each month or part of a month late adds a share of the tax, up to a cap.
  const months = lapsed ? Math.ceil((now.getTime() - Date.parse(v.taxUntil)) / (30 * DAY)) : 0;
  const rate = "latePenaltyPercentPerMonth" in rule ? rule.latePenaltyPercentPerMonth : 0;
  const cap = "latePenaltyCapPercent" in rule ? rule.latePenaltyCapPercent : 0;
  const penalty = Math.round((amount * Math.min(months * rate, cap)) / 100);
  return { mode: "quarterly", due, amount, penalty, until: v.taxUntil,
    note: lapsed ? `Lapsed on ${day(v.taxUntil)}; late penalty ₹${penalty} for ${months} month(s).` : rule.note };
}

/** The next tax end date after paying one quarter, counted from today if it has lapsed. */
export function nextQuarter(until: string, now = new Date()): string {
  const d = new Date(Math.max(Date.parse(until), now.getTime()));
  d.setMonth(d.getMonth() + 3);
  return d.toISOString();
}

/** Checks added to a request when challans or toll dues are pending. */
export function duesChecks(service: string, regNo: string, challans: Challan[], tolls: TollDue[]): Check[] {
  const checks: Check[] = [];
  const open = challans.filter((c) => c.regNo === regNo && c.status !== "paid");
  if (policy.blockedByChallans.includes(service)) {
    const court = open.filter((c) => c.status === "court");
    if (court.length) checks.push({ key: "challans", label: "Traffic challans", status: "blocked", detail: `${court.length} challan(s) sent to court. Settle them in court or at a Lok Adalat, then apply.` });
    else if (open.length) checks.push({ key: "challans", label: "Traffic challans", status: "blocked", detail: `${open.length} unpaid, ₹${open.reduce((n, c) => n + c.amount, 0)}. Pay them under Dues, then apply.` });
    else checks.push({ key: "challans", label: "Traffic challans", status: "on_record", detail: "None pending on the challan system." });
  }
  const owed = tolls.filter((t) => t.regNo === regNo && !t.paid);
  if (policy.blockedByTolls.includes(service)) {
    checks.push(owed.length
      ? { key: "tolls", label: "Toll dues", status: "blocked", detail: `₹${owed.reduce((n, t) => n + t.amount, 0)} unpaid at ${owed.map((t) => t.plaza).join(", ")}. Pay them under Dues, then apply.` }
      : { key: "tolls", label: "Toll dues", status: "on_record", detail: "None pending." });
  }
  return checks;
}
