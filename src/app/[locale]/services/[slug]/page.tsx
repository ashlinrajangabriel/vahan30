import Link from "next/link";
import { notFound } from "next/navigation";
import { apply } from "../../../actions.ts";
import { serviceBySlug, serviceName } from "../../../../lib/domain/reference.ts";
import { translator } from "../../../../lib/i18n/index.ts";
import { currentUser } from "../../../../lib/session-user.ts";

export default async function ServicePage({ params, searchParams }: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale, slug } = await params;
  const { error } = await searchParams;
  const service = serviceBySlug(slug);
  if (!service) notFound();
  const t = translator(locale);
  const user = await currentUser();
  const canApply = user?.role === "citizen" || user?.role === "dealer";

  return (
    <>
      <h1>{serviceName(service, locale)}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <dl className="panel">
        <dt>{t("forms")}</dt><dd>{service.forms.join(", ")}</dd>
        <dt>{t("fee")}</dt><dd>{service.fee}</dd>
        <dt>{t("rule")}</dt><dd>{service.rule}</dd>
        {service.applyWithin && (<><dt>{t("applyWithin")}</dt><dd>{service.applyWithin}</dd></>)}
        <dt>{t("timeLimit")}</dt>
        <dd>{service.stages.map((s) => `${s.role}: ${s.slaDays}`).join(" → ")} ({t("workingDays")})</dd>
      </dl>
      <h2>{t("documents")}</h2>
      <ul>{service.documents.map((d) => <li key={d}>{d}</li>)}</ul>
      {canApply ? (
        <form className="row" action={apply}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="service" value={service.slug} />
          <label>{t("regNumber")}
            <input name="vehicle" required maxLength={14} placeholder="TN01AB1234" autoCapitalize="characters" autoComplete="off" />
          </label>
          <button>{t("apply")}</button>
        </form>
      ) : (
        <p><Link href={`/${locale}/demo`}>{t("signInDemo")}</Link></p>
      )}
    </>
  );
}
