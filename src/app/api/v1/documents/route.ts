import { saveDocumentBytes, transact } from "../../../../lib/data/persist.ts";
import { storeDocument } from "../../../../lib/data/store.ts";
import { MAX_BYTES } from "../../../../lib/domain/documents.ts";
import { QUESTIONS } from "../../../../lib/domain/requirements.ts";
import { RuleError } from "../../../../lib/domain/types.ts";
import { DEFAULT_LOCALE, isLocale } from "../../../../lib/i18n/index.ts";
import { currentUser } from "../../../../lib/session-user.ts";

export const dynamic = "force-dynamic";

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim().slice(0, 200) : "";
};

/**
 * An applicant uploads one document, from the apply page or for an item sent back.
 * A plain form post, so it works without JavaScript; the reply is a redirect back to the page.
 */
export async function POST(request: Request) {
  // Only forms from this site: browsers always send Origin on a cross-site post.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) return new Response("Forbidden", { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 20_000) return new Response("File too large", { status: 413 });

  const form = await request.formData();
  const locale = isLocale(text(form, "locale")) ? text(form, "locale") : DEFAULT_LOCALE;
  const service = text(form, "service");
  const subject = text(form, "subject").toUpperCase();
  const appNo = text(form, "app");
  const query = new URLSearchParams();
  let path: string;
  if (appNo) {
    path = `/${locale}/track`;
    query.set("no", appNo);
  } else {
    path = /^[a-z0-9-]{1,60}$/.test(service) ? `/${locale}/services/${service}` : `/${locale}/services`;
    query.set("vehicle", subject);
    for (const q of QUESTIONS[service] ?? []) if (text(form, `q_${q.name}`)) query.set(q.name, text(form, `q_${q.name}`));
  }
  try {
    const file = form.get("file");
    if (!(file instanceof File)) throw new RuleError("Choose a file.");
    if (file.size > MAX_BYTES) throw new RuleError("The file is over 2 MB. Scan at a lower resolution or as a PDF.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    await transact(async () => {
      const user = await currentUser();
      if (!user) throw new RuleError("Sign in to upload.");
      const doc = storeDocument(user, { service, subject, key: text(form, "key"), appNo: appNo || undefined }, file.name, bytes);
      await saveDocumentBytes(doc);
    });
  } catch (e) {
    if (!(e instanceof RuleError)) throw e;
    query.set("error", e.message);
  }
  return new Response(null, { status: 303, headers: { Location: `${path}?${query}`, "Cache-Control": "no-store" } });
}
