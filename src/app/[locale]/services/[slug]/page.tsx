import { DOC_TYPES, isFileItem, sizeText } from "../../../../lib/domain/documents.ts";
import Link from "next/link";
import { notFound } from "next/navigation";
import { apply } from "../../../actions.ts";
import { CheckList } from "../../../../components/check-list.tsx";
import { Icon } from "../../../../components/icon.tsx";
import { pendingDocument, applicantFacts, checksFor, subjectsFor } from "../../../../lib/data/store.ts";
import { serviceBySlug, serviceName } from "../../../../lib/domain/reference.ts";
import { cleanAnswers, CITIZEN, questionsFor } from "../../../../lib/domain/requirements.ts";
import { translator } from "../../../../lib/i18n/index.ts";
import { currentUser } from "../../../../lib/session-user.ts";

const FORM_ID = "apply-form";

export default async function ServicePage({ params, searchParams }: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale, slug } = await params;
  const query = await searchParams;
  const service = serviceBySlug(slug);
  if (!service) notFound();
  const t = translator(locale);
  const user = await currentUser();
  const canApply = !!user && service.audience.includes(user.role);
  const audienceNote = !canApply && user && ["citizen", "dealer"].includes(user.role) ? t(service.audience.includes("dealer") && !service.audience.includes("citizen") ? "dealerOnly" : "citizenOnly") : null;

  const mine = canApply ? subjectsFor(service, user) : [];
  // The first subject is chosen until the applicant picks another.
  const record = mine.find((v) => v.id === query.vehicle) ?? mine[0];
  const applicant = canApply ? applicantFacts(user) : CITIZEN;
  const questions = questionsFor(slug, applicant);
  const answers = cleanAnswers(slug, query, applicant);
  const checks = record ? checksFor(service, user!, record.id, answers).checks : [];
  const stepLabel = service.subject === "licence" ? t("stepLicence") : service.subject === "new_vehicle" ? t("stepStock") : t("stepVehicle");
  const blocked = checks.some((c) => c.status === "blocked");
  const visits = checks.some((c) => c.status === "visit");
  const toProvide = checks.filter((c) => c.status === "upload" || c.status === "consent" || c.status === "visit");
  const changes = checks.filter((c) => c.value);
  const settled = checks.filter((c) => (c.status === "on_record" || c.status === "not_needed") && !c.value);

  /** Choices are plain links-as-forms, so the page works without JavaScript. */
  const choose = (name: string, value: string) => {
    const next = { vehicle: record?.id ?? "", ...answers, [name]: value };
    return Object.entries(next).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);
  };

  return (
    <div className="page">
      <Link className="back" href={`/${locale}/services`}><Icon name="arrow" /> {t("backToServices")}</Link>
      <div className="page-head">
        <div>
          <h1>{serviceName(service, locale)}</h1>
          <p>{canApply ? t("guidedIntro") : service.summary[locale] ?? service.summary.en}</p>
        </div>
        <div className="chips">
          <span className="meta"><Icon name="file" /> {service.forms[0]} · {service.rule}</span>
          {record && (
            <span className="readiness">
              {t("checkTitle")}
              <strong>{settled.length} / {checks.length} {t("readyCount")}</strong>
            </span>
          )}
        </div>
      </div>
      {query.error && <p className="error" role="alert">{query.error}</p>}

      <div className="layout">
        <div>
          {!canApply && (
            <section className="card">
              <h2 className="step">{t("documents")}</h2>
              <p className="muted">{t("dependsOnVehicle")}</p>
              <ul>{service.documents.map((d) => <li key={d}>{d}</li>)}</ul>
              <p className="hint">{audienceNote ?? t("signInDemo")}</p>
            </section>
          )}

          {canApply && (
            <section className="card">
              <h2 className="step"><b>1</b> {stepLabel}</h2>
              {mine.length === 0 && <p>{service.subject === "vehicle" ? t("noVehicles") : t("nothingEligible")}</p>}
              <ul className="choices">
                {mine.map((v) => (
                  <li key={v.id}>
                    <form>
                      {choose("vehicle", v.id)}
                      <button className="choice vehicle" aria-pressed={v.id === record?.id}>
                        <Icon name={v.icon} />
                        <span>{v.title}<small className="mono">{v.detail}</small></span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
              {questions.map((q) => (
                <div key={q.name}>
                  <span className="field-label">{q.label}</span>
                  <ul className="choices">
                    {q.options.map((o) => (
                      <li key={o.value}>
                        <form>
                          {choose(q.name, o.value)}
                          <button className="choice" aria-pressed={answers[q.name] === o.value}>{o.label}</button>
                        </form>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}

          {record && (
            <section className="card">
              <h2 className="step"><b>2</b> {t("stepProvide")}</h2>
              <p><strong>{blocked ? t("fixFirst") : visits ? t("oneVisit") : t("noVisit")}</strong></p>
              {checks.filter((c) => c.status === "blocked").map((c) => (
                <p key={c.key} className="error">{c.label}: {c.detail}</p>
              ))}
              {changes.map((c) => (
                <div key={c.key} className="tip"><strong>{t("willChange")}: {c.label}</strong><br />{c.detail}</div>
              ))}
              {toProvide.length === 0 && !blocked && <p className="muted">{t("nothingToUpload")}</p>}
              {toProvide.some((c) => c.status === "upload" && isFileItem(c.key)) && !blocked && <p className="hint">{t("fileRules")}</p>}
              <div className="provide">
                {toProvide.map((c) => (
                  <div key={c.key}>
                    <span className={`pill-tag ${c.status}`}>{t(`ck_${c.status}`)}</span>
                    <strong>{c.label}</strong>
                    <small>{c.detail}{c.status === "consent" && <> {t("consentNote")}</>}</small>
                    {c.status === "upload" && !blocked && isFileItem(c.key) && (() => {
                      const doc = pendingDocument(user!, slug, record.id, c.key);
                      return (
                        <>
                          {doc && <p className="doc-line"><Icon name="file" /> <a href={`/api/v1/documents/${doc.id}`} target="_blank" rel="noopener">{doc.name}</a> · {DOC_TYPES[doc.type]} · {sizeText(doc.size)}</p>}
                          <form className="upload" action="/api/v1/documents" method="post" encType="multipart/form-data">
                            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="service" value={slug} />
                            <input type="hidden" name="subject" value={record.id} /><input type="hidden" name="key" value={c.key} />
                            {Object.entries(answers).map(([k, v]) => <input key={k} type="hidden" name={`q_${k}`} value={v} />)}
                            <input type="file" name="file" accept="application/pdf,image/jpeg,image/png" required aria-label={c.label} />
                            <button className="button secondary">{doc ? t("replaceFile") : t("uploadFile")}</button>
                          </form>
                        </>
                      );
                    })()}
                    {c.status === "upload" && !blocked && !isFileItem(c.key) && (
                      c.key === "new_address"
                        ? <textarea form={FORM_ID} name={`ref_${c.key}`} required maxLength={200} rows={2} aria-label={c.label} />
                        : <input form={FORM_ID} name={`ref_${c.key}`} required maxLength={60} placeholder={c.key.startsWith("new_") || c.key === "buyer_mobile" ? "" : t("refHint")}
                            inputMode={c.key === "buyer_mobile" ? "tel" : undefined} aria-label={c.label} />
                    )}
                  </div>
                ))}
              </div>
              <details>
                <summary className="field-label">{t("fromRegister")} ({settled.length})</summary>
                <CheckList checks={settled} t={t} />
              </details>
            </section>
          )}
        </div>

        <div>
          <aside className="card summary">
            <h2 className="step"><Icon name="file" /> {t("serviceSummary")}</h2>
            <dl>
              <dt>{t("forms")}</dt><dd className="mono">{service.forms.join(", ")}</dd>
              <dt>{t("rule")}</dt><dd className="mono">{service.rule}</dd>
              <dt className="wide">{t("fee")}</dt><dd className="wide">{service.fee}</dd>
              {service.applyWithin && (<><dt className="wide">{t("applyWithin")}</dt><dd className="wide">{service.applyWithin}</dd></>)}
              <dt className="wide">{t("timeLimit")}</dt>
              <dd className="wide">
                {service.stages.map((s) => `${t(`tl_${s.role}` as Parameters<typeof t>[0])}: ${s.slaDays}`).join(" → ")}{" "}
                ({service.stages.reduce((n, s) => n + s.slaDays, 0)} {t("workingDays")})
              </dd>
            </dl>
          </aside>

          {record && (
            <aside className="card">
              <h2 className="step">{t("readyToApply")}</h2>
              <ul className="ready">
                {checks.map((c) => (
                  <li key={c.key}><span>{c.label}</span><span className={`pill-tag ${c.status}`}>{t(`ck_${c.status}`)}</span></li>
                ))}
              </ul>
              <form id={FORM_ID} action={apply}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="service" value={service.slug} />
                <input type="hidden" name="vehicle" value={record.id} />
                {questions.map((q) => <input key={q.name} type="hidden" name={q.name} value={answers[q.name]} />)}
                <label className="declare"><input type="checkbox" required disabled={blocked} /> {t("declaration")}</label>
                <button className="wide-button" disabled={blocked}><Icon name="send" /> {t("submitApplication")}</button>
              </form>
            </aside>
          )}

          {checks.some((c) => c.key === "police" && c.status === "upload") && <p className="tip"><Icon name="info" /> {t("tipText")}</p>}
        </div>
      </div>
    </div>
  );
}
