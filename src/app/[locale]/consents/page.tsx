import { notFound } from "next/navigation";
import { consent } from "../../actions.ts";
import { db } from "../../../lib/data/store.ts";
import { serviceBySlug, serviceName } from "../../../lib/domain/reference.ts";
import { translator } from "../../../lib/i18n/index.ts";
import { currentUser } from "../../../lib/session-user.ts";

export default async function Consents({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  const { error } = await searchParams;
  const user = await currentUser();
  if (!user) notFound();
  const t = translator(locale);
  const waiting = db().applications
    .filter((a) => a.status === "in_progress" && a.consents.some((c) => c.userId === user.id && !c.givenAt))
    .slice(0, 50);

  return (
    <>
      <h1>{t("consents")}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {waiting.map((a) => (
        <section className="card" key={a.no}>
          <h2>{a.no} · {serviceName(serviceBySlug(a.service)!, locale)}</h2>
          <p>{a.vehicle}</p>
          <form className="row" action={consent}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="no" value={a.no} />
            <input type="hidden" name="version" value={a.version} />
            <button name="decision" value="accept">{t("accept")}</button>
            <button name="decision" value="refuse">{t("refuse")}</button>
          </form>
        </section>
      ))}
      {waiting.length === 0 && <p className="panel">{t("noConsents")}</p>}
    </>
  );
}
