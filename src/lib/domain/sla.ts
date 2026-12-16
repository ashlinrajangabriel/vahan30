const DAY = 86_400_000;
const IST_OFFSET = 5.5 * 3_600_000;

/** ISO dates (YYYY-MM-DD, India time) that are not working days, besides Sundays. */
export const HOLIDAYS = new Set<string>();

const isWorkingDay = (ms: number) => {
  const local = new Date(ms + IST_OFFSET);
  return local.getUTCDay() !== 0 && !HOLIDAYS.has(local.toISOString().slice(0, 10));
};

export function addWorkingDays(start: Date, days: number): Date {
  let ms = start.getTime();
  for (let left = days; left > 0; ) {
    ms += DAY;
    if (isWorkingDay(ms)) left -= 1;
  }
  return new Date(ms);
}

export type SlaState = "onTrack" | "atRisk" | "breached";

export function slaState(startedAt: Date, slaDays: number, now: Date): SlaState {
  const due = addWorkingDays(startedAt, slaDays).getTime();
  if (now.getTime() > due) return "breached";
  const used = (now.getTime() - startedAt.getTime()) / (due - startedAt.getTime());
  return used >= 0.75 ? "atRisk" : "onTrack";
}
