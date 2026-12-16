/** Passes and time windows for forest and hill routes. These are not RTO permits; the register supplies the vehicle facts. */
import table from "../../../data/reference/travel-routes.json" with { type: "json" };
import type { VehicleRecord } from "./requirements.ts";

export interface Route {
  id: string; name: string; states: string[]; kind: "forest_transit" | "hill_epass" | "night_closure"; authority: string;
  opens: string; closes: string; maxMinutes: number | null; passNeeded: boolean; exemptPrefixes: string[]; rules: string[]; status: string;
  /** Default limits; null means no limit. */
  dailyCap: DailyCap;
  /** Length of an entry slot in minutes, for routes limited per slot. */
  slotMinutes: number | null;
  /** Registration prefixes treated as local residents for the reserved quota. */
  residentPrefixes: string[];
}

export interface DailyCap {
  weekday: number | null;
  weekend: number | null;
  /** Passes per entry slot; needs the route to have slots. */
  perSlot: number | null;
  /** Of the day's passes, how many are kept for local residents. */
  residentReserve: number;
}

/** A change to a route's daily limit, kept for the audit trail. */
export interface CapChange { route: string; cap: DailyCap; by: string; at: string; reason: string }

/** The limit that applies on a date: weekend figures for Saturday and Sunday. */
export function capFor(cap: DailyCap, date: string): number | null {
  const weekday = new Date(`${date}T12:00:00+05:30`).getUTCDay();
  return weekday === 0 || weekday === 6 ? cap.weekend : cap.weekday;
}

export interface TravelPass {
  no: string; route: string; regNo: string; holderId: string; date: string; entry: string; issuedAt: string;
  resident: boolean;
  /** Recorded by the checkpost officer. */
  enteredAt: string | null;
  exitedAt: string | null;
  checkedBy: string | null;
}

export const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** The entry slot a time falls in, as "06:00–08:00", counted from the route's opening time. */
export function slotOf(route: Route, entry: string): string | null {
  if (!route.slotMinutes) return null;
  const open = minutesOf(route.opens);
  const start = open + Math.floor((minutesOf(entry) - open) / route.slotMinutes) * route.slotMinutes;
  return `${hhmm(start)}–${hhmm(start + route.slotMinutes)}`;
}

export const isResident = (route: Route, regNo: string) => route.residentPrefixes.some((p) => regNo.startsWith(p));

/**
 * How many passes this driver can still get: the smallest of the day's limit,
 * the visitors' share (the day less the residents' reserve) and the slot's limit.
 */
export function availability(route: Route, limits: DailyCap, issued: TravelPass[], date: string, entry: string, resident: boolean):
  { left: number | null; bound: "day" | "visitors" | "slot" | null } {
  const sameDay = issued.filter((p) => p.route === route.id && p.date === date);
  const options: { left: number; bound: "day" | "visitors" | "slot" }[] = [];
  const day = capFor(limits, date);
  if (day !== null) {
    options.push({ left: day - sameDay.length, bound: "day" });
    if (!resident && limits.residentReserve > 0) {
      options.push({ left: day - limits.residentReserve - sameDay.filter((p) => !p.resident).length, bound: "visitors" });
    }
  }
  const slot = slotOf(route, entry);
  if (slot && limits.perSlot !== null) options.push({ left: limits.perSlot - sameDay.filter((p) => slotOf(route, p.entry) === slot).length, bound: "slot" });
  if (!options.length) return { left: null, bound: null };
  const tightest = options.reduce((a, b) => (b.left < a.left ? b : a));
  return { left: Math.max(0, tightest.left), bound: tightest.bound };
}

/** Can a vehicle enter now and still be out before the route closes? */
export function canEnterNow(route: Route, now = new Date()): boolean {
  const ist = new Date(now.getTime() + 5.5 * 3_600_000);
  const m = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return m >= minutesOf(route.opens) && m + (route.maxMinutes ?? 0) <= minutesOf(route.closes);
}

/** Where a pass stands at the checkpost. */
export function passState(route: Route, p: TravelPass): "expected" | "inside" | "exited" | "overstayed" {
  if (!p.enteredAt) return "expected";
  const end = p.exitedAt ? Date.parse(p.exitedAt) : null;
  const limit = route.maxMinutes ? Date.parse(p.enteredAt) + route.maxMinutes * 60_000 : null;
  if (limit && (end ?? Date.now()) > limit) return "overstayed";
  return end ? "exited" : "inside";
}

export const ROUTES = table.routes as Route[];
export const routeById = (id: string | undefined) => ROUTES.find((r) => r.id === id);

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export interface PassCheck { verdict: "ok" | "exempt" | "stop"; lines: { label: string; ok: boolean; detail: string }[] }

/** Can this vehicle use the route at this time, and is a pass needed? */
export function passCheck(route: Route, v: VehicleRecord | undefined, date: string, entry: string, now = new Date()): PassCheck {
  if (!v) return { verdict: "stop", lines: [{ label: "Registration", ok: false, detail: "No such vehicle on the register." }] };
  const on = new Date(`${date}T${entry}:00+05:30`);
  const valid = (iso: string | null) => !!iso && new Date(iso) >= on;
  const lines: PassCheck["lines"] = [
    { label: "Insurance", ok: valid(v.insuranceUntil), detail: valid(v.insuranceUntil) ? `Valid on the day (until ${day(v.insuranceUntil)})` : "Not valid on the day of travel." },
  ];
  if (v.fuel !== "electric") lines.push({ label: "Pollution (PUC)", ok: valid(v.pucUntil), detail: valid(v.pucUntil) ? `Valid on the day (until ${day(v.pucUntil!)})` : "Not valid on the day of travel." });
  if (v.use === "transport") lines.push({ label: "Fitness", ok: valid(v.fitnessUntil), detail: valid(v.fitnessUntil) ? "Valid on the day" : "Not valid on the day of travel." });
  const start = minutesOf(entry);
  const end = start + (route.maxMinutes ?? 0);
  const inWindow = start >= minutesOf(route.opens) && end <= minutesOf(route.closes);
  lines.push({ label: "Time window", ok: inWindow, detail: inWindow
    ? route.maxMinutes ? `Enter at ${entry}; be out by ${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")} (${route.maxMinutes} minutes allowed).` : `Open ${route.opens} to ${route.closes}.`
    : route.maxMinutes ? `Entry must leave ${route.maxMinutes} minutes before ${route.closes} closing; the route opens at ${route.opens}.` : `Closed outside ${route.opens} to ${route.closes}.` });
  if (on.getTime() < now.getTime() - 86_400_000) lines.push({ label: "Date", ok: false, detail: "The date has passed." });
  const exempt = route.exemptPrefixes.some((p) => v.regNo.startsWith(p));
  if (exempt) lines.push({ label: "Pass", ok: true, detail: `Vehicles registered with ${route.exemptPrefixes.join(", ")} are exempt.` });
  else if (!route.passNeeded) lines.push({ label: "Pass", ok: true, detail: "No pass needed; keep to the time window." });
  const ok = lines.every((l) => l.ok);
  return { verdict: !ok ? "stop" : exempt || !route.passNeeded ? "exempt" : "ok", lines };
}
