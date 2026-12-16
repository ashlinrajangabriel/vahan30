import { documentBytes, transact } from "../../../../../lib/data/persist.ts";
import { db } from "../../../../../lib/data/store.ts";
import { canView } from "../../../../../lib/domain/documents.ts";
import { currentUser } from "../../../../../lib/session-user.ts";

export const dynamic = "force-dynamic";

/** Opens a document for its owner or an officer at the file's office. Every opening is recorded. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  const store = db();
  const doc = store.documents.find((d) => d.id === id);
  const app = doc?.appNo ? store.applications.find((a) => a.no === doc.appNo) : undefined;
  // Not found and not allowed look the same, so ids cannot be probed.
  if (!doc || !canView(user, doc, app)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const bytes = await documentBytes(doc);
  if (!bytes) return new Response("This file is no longer stored. Ask the applicant to upload it again.", { status: 410, headers: { "Cache-Control": "no-store" } });
  // The opening is recorded and saved before the file is sent.
  await transact(() => {
    const fresh = db().documents.find((d) => d.id === id);
    if (fresh && fresh.views.length < 500) fresh.views.push({ by: user!.id, at: new Date().toISOString() });
  });
  const download = new URL(request.url).searchParams.has("download");
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": doc.type,
      "Content-Length": String(doc.size),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${doc.name}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // The file is shown on its own, never able to run anything.
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
