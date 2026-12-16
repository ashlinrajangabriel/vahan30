import offices from "../../../data/reference/offices.json" with { type: "json" };
import services from "../../../data/reference/services.json" with { type: "json" };
import states from "../../../data/reference/states.json" with { type: "json" };
import type { Service } from "./types.ts";

export const SERVICES = services as unknown as Service[];
export const STATES = states;

export const serviceBySlug = (slug: string) => SERVICES.find((s) => s.slug === slug);
export const officesByState = (code: string) => offices.states.find((s) => s.code === code)?.offices;
export const serviceName = (s: Service, locale: string) => s.name[locale] ?? s.name.en!;

const VEHICLE = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/;

export function normaliseVehicle(input: string): string | null {
  const v = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return VEHICLE.test(v) ? v : null;
}
