import { notFound } from "next/navigation";
import { CheckList } from "../../../../components/check-list.tsx";
import { db } from "../../../../lib/data/store.ts";
import { cleanAnswers, QUESTIONS, requirements } from "../../../../lib/domain/requirements.ts";
import { apply } from "../../../actions.ts";
import { serviceBySlug, serviceName } from "../../../../lib/domain/reference.ts";
import { translator } from "../../../../lib/i18n/index.ts";
import { currentUser } from "../../../../lib/session-user.ts";

export default async function ServicePage({ params, searchParams }: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale, slug } = await params;
  const query = await searchParams;
  const { error } = query;
  const service = serviceBySlug(slug);
  if (!service) notFound();
  const t = translator(locale);
  const user = await currentUser();
  const canApply = user?.role === "citizen" || user?.role === "dealer";

  const mine = canApply ? db().vehicles.filter((v) => v.ownerId === user.id) : [];
  const record = mine.find((v) => v.regNo === query.vehicle);
  const questions = QUESTIONS[slug] ?? [];
  const answers = cleanAnswers(slug, query);
  const checks = record ? requirements(slug, record, answers) : [];
  const blocked = checks.some((c) => c.status === "blocked");
  const visits = checks.filter((c) => c.status === "visit").length;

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
      {!canApply ? (
        <>
          <h2>{t("documents")}</h2>
          <p className="hint">{t("dependsOnVehicle")}</p>
          <ul>{service.documents.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="hint">{t("signInDemo")}</p>
        </>
      ) : (
        <>
          <h2>{t("checkTitle")}</h2>
          <form className="row panel">
            <label>{t("myVehicle")}
              <select name="vehicle" defaultValue={record?.regNo ?? mine[0]?.regNo}>
                {mine.map((v) => <option key={v.regNo} value={v.regNo}>{v.regNo} · {v.description}</option>)}
              </select>
            </label>
            {questions.map((q) => (
              <label key={q.name}>{q.label}
                <select name={q.name} defaultValue={answers[q.name]}>
                  {q.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            ))}
            <button>{t("check")}</button>
          </form>
          {record && (
            <form className="card" action={apply}>
              <p><strong>{blocked ? t("fixFirst") : visits ? t("oneVisit") : t("noVisit")}</strong></p>
              <CheckList checks={checks} t={t} askReferences={!blocked} />
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="service" value={service.slug} />
              <input type="hidden" name="vehicle" value={record.regNo} />
              {questions.map((q) => <input key={q.name} type="hidden" name={q.name} value={answers[q.name]} />)}
              {!blocked && <button>{t("apply")}</button>}
            </form>
          )}
        </>
      )}
    </>
  );
}
