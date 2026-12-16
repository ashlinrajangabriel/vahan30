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
      {waiting.map((a) => {
        const party = a.consents.find((c) => c.userId === user.id && !c.givenAt)!.party;
        const vehicle = db().vehicles.find((v) => v.regNo === a.vehicle);
        const applicant = db().users.find((u) => u.id === a.applicantId);
        return (
        <section className="card" key={a.no}>
          <h2>{serviceName(serviceBySlug(a.service)!, locale)}</h2>
          <p className="mono">{a.no} · {a.vehicle}</p>
          <dl>
            <dt>{t("consentAsk")}</dt><dd>{t(party === "buyer" ? "consentBuyer" : "consentLender")}</dd>
            <dt>{t("applicantLabel")}</dt><dd>{applicant?.name}</dd>
            {vehicle && <><dt>{t("vehicleLabel")}</dt><dd>{vehicle.description}</dd></>}
          </dl>
          <ul className="ready">
            {a.checks.filter((c) => c.status === "on_record").map((c) => (
              <li key={c.key}><span>{c.label}<small className="muted"> · {c.detail}</small></span><span className={`pill-tag ${c.status}`}>{t(`ck_${c.status}`)}</span></li>
            ))}
          </ul>
          <form className="row" action={consent}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="no" value={a.no} />
            <input type="hidden" name="version" value={a.version} />
            <button name="decision" value="accept">{t("accept")}</button>
            <button name="decision" value="refuse">{t("refuse")}</button>
          </form>
        </section>
        );
      })}
      {waiting.length === 0 && <p className="panel">{t("noConsents")}</p>}
    </>
  );
}
