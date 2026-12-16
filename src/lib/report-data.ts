import { db } from "./data/store.ts";
import { SERVICES } from "./domain/reference.ts";
import { ageing, collections, lastDays, officerReport, serviceReport } from "./domain/reports.ts";
import type { User } from "./domain/types.ts";

/** Who may see office reports: the office's supervisors, HR, vigilance and the state. */
export const REPORT_ROLES = ["approver", "rto", "hr", "vigilance", "state_admin"];
export const REPORT_PERIODS = [30, 90, 365];

export function reportsFor(user: User, days: number) {
  const store = db();
  const office = user.office;
  // Office staff see their own office; state-level roles see every office.
  const apps = office ? store.applications.filter((a) => a.office === office) : store.applications;
  const staff = store.users.filter((u) => ["clerk", "inspector", "approver", "rto"].includes(u.role) && (!office || u.office === office));
  const period = lastDays(days);
  return {
    services: serviceReport(apps, SERVICES, period),
    officers: officerReport(apps, store.complaints, staff, period),
    ageing: ageing(apps),
    collections: collections(store.receipts, period),
    scope: office ?? "All offices",
  };
}
