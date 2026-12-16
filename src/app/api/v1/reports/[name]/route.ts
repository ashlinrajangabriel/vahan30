import { REPORT_PERIODS, REPORT_ROLES, reportsFor } from "../../../../../lib/report-data.ts";
import { toCsv } from "../../../../../lib/domain/reports.ts";
import { currentUser } from "../../../../../lib/session-user.ts";

export const dynamic = "force-dynamic";
const NAMES = ["services", "officers", "ageing", "collections"] as const;

/** Each report as CSV, for staff who may see it. */
export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const user = await currentUser();
  const kind = NAMES.find((n) => `${n}.csv` === name);
  if (!user || !REPORT_ROLES.includes(user.role) || !kind) return new Response("Not found", { status: 404 });
  const days = Number(new URL(request.url).searchParams.get("days"));
  const data = reportsFor(user, REPORT_PERIODS.includes(days) ? days : 30);
  return new Response(toCsv(data[kind] as unknown as Record<string, unknown>[]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
