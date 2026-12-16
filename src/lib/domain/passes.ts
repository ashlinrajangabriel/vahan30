/** Passes and time windows for forest and hill routes. These are not RTO permits; the register supplies the vehicle facts. */
import table from "../../../data/reference/travel-routes.json" with { type: "json" };
import type { VehicleRecord } from "./requirements.ts";

export interface Route {
  id: string; name: string; states: string[]; kind: "forest_transit" | "hill_epass" | "night_closure"; authority: string;
  opens: string; closes: string; maxMinutes: number | null; passNeeded: boolean; exemptPrefixes: string[]; rules: string[]; status: string;
  /** Default passes per day; null means no limit. */
  dailyCap: DailyCap;
}

export interface DailyCap { weekday: number | null; weekend: number | null }

/** A change to a route's daily limit, kept for the audit trail. */
export interface CapChange { route: string; cap: DailyCap; by: string; at: string; reason: string }

/** The limit that applies on a date: weekend figures for Saturday and Sunday. */
export function capFor(cap: DailyCap, date: string): number | null {
  const weekday = new Date(`${date}T12:00:00+05:30`).getUTCDay();
  return weekday === 0 || weekday === 6 ? cap.weekend : cap.weekday;
}

export interface TravelPass { no: string; route: string; regNo: string; holderId: string; date: string; entry: string; issuedAt: string }

export const ROUTES = table.routes as Route[];
export const routeById = (id: string | undefined) => ROUTES.find((r) => r.id === id);

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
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
  const start = minutes(entry);
  const end = start + (route.maxMinutes ?? 0);
  const inWindow = start >= minutes(route.opens) && end <= minutes(route.closes);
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
