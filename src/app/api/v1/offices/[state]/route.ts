import { officesByState } from "../../../../../lib/domain/reference.ts";

export async function GET(_request: Request, { params }: { params: Promise<{ state: string }> }) {
  const offices = officesByState((await params).state.toUpperCase());
  if (!offices) return Response.json({ error: "Unknown state code" }, { status: 404 });
  return Response.json({ offices }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
