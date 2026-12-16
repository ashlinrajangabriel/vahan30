/**
 * Tools for foreign visitors: whether their licence lets them drive, and
 * whether a rental vehicle is licensed and insured. Rules are central unless
 * a state setting says otherwise.
 */
import policy from "../../../data/reference/foreigner-policy.json" with { type: "json" };
import type { VehicleRecord } from "./requirements.ts";

export type RentalRule = "allowed" | "not_allowed" | "to_confirm";
export interface StatePolicy { selfDriveRental: RentalRule; note: string }

export function statePolicy(code: string, table: { default: StatePolicy; states: Record<string, StatePolicy> } = policy as never): StatePolicy {
  return table.states[code] ?? table.default;
}

export type LicenceHeld = "idp" | "home" | "indian";

/** A foreign licence with an IDP is recognised for one year from entry. */
export function canDrive(licence: LicenceHeld, entered: Date | null, now = new Date()): { ok: boolean; until: Date | null; message: string } {
  if (licence === "indian") return { ok: true, until: null, message: "Your Indian driving licence applies. Carry it, or show it in DigiLocker or mParivahan." };
  if (licence === "home") {
    return { ok: false, until: null, message: "A foreign licence alone is not enough. Get an International Driving Permit in the country that issued your licence before you travel." };
  }
  if (!entered) return { ok: false, until: null, message: "Enter the date you arrived in India." };
  const until = new Date(entered);
  until.setFullYear(until.getFullYear() + 1);
  return until > now
    ? { ok: true, until, message: "You may drive with your foreign licence and IDP. Carry both, with your passport." }
    : { ok: false, until, message: "The one-year period has ended. If you live here, apply for an Indian driving licence with your passport, visa or OCI card, and address proof." };
}

export interface RentalCheck { verdict: "ok" | "warn" | "stop"; lines: { label: string; ok: boolean; detail: string }[] }

/** Shows only fleet and validity facts, never a private owner's details. */
export function checkRental(v: VehicleRecord | undefined, rule: StatePolicy, now = new Date()): RentalCheck {
  if (!v) return { verdict: "stop", lines: [{ label: "Registration", ok: false, detail: "No such vehicle on the register. Do not rent it." }] };
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  const valid = (iso: string | null) => !!iso && new Date(iso) >= now;
  const lines: RentalCheck["lines"] = [
    { label: "Rental licence", ok: !!v.rentalLicence, detail: v.rentalLicence ? `${v.rentalLicence}, held by ${v.ownerName}` : "Not a licensed rental vehicle. Private vehicles may not be rented out." },
    { label: "Insurance", ok: valid(v.insuranceUntil), detail: valid(v.insuranceUntil) ? `Valid until ${day(v.insuranceUntil)}` : `Lapsed on ${day(v.insuranceUntil)}. Do not drive it.` },
  ];
  if (v.use === "transport") lines.push({ label: "Fitness", ok: valid(v.fitnessUntil), detail: v.fitnessUntil ? `Valid until ${day(v.fitnessUntil)}` : "None on record" });
  if (v.fuel !== "electric") lines.push({ label: "Pollution (PUC)", ok: valid(v.pucUntil), detail: v.pucUntil ? `Valid until ${day(v.pucUntil)}` : "None on record" });
  if (rule.selfDriveRental !== "allowed") {
    lines.push({ label: "State rule", ok: false, detail: rule.selfDriveRental === "not_allowed"
      ? "This state does not allow self-drive rental for foreign visitors."
      : rule.note });
  }
  const failed = lines.filter((l) => !l.ok);
  const stop = failed.some((l) => l.label !== "State rule" || rule.selfDriveRental === "not_allowed");
  return { verdict: stop ? "stop" : failed.length ? "warn" : "ok", lines };
}
