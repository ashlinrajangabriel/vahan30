import Link from "next/link";
import { Icon } from "../../components/icon.tsx";
import { ServiceDirectory } from "../../components/service-directory.tsx";
import { db, DEMO_OFFICE } from "../../lib/data/store.ts";
import { serviceBySlug, serviceName } from "../../lib/domain/reference.ts";
import { slaState } from "../../lib/domain/sla.ts";
import { currentStage } from "../../lib/domain/workflow.ts";
import { translator } from "../../lib/i18n/index.ts";
import { demoMode } from "../../lib/security/session.ts";

export default async function Home({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { locale } = await params;
  const { category } = await searchParams;
  const t = translator(locale);
  const open = db().applications.filter((a) => a.office === DEMO_OFFICE && a.status === "in_progress");
  const late = open.filter((a) =>
    slaState(new Date(a.stageStartedAt), currentStage(a, serviceBySlug(a.service)!).slaDays, new Date()) === "breached").length;
  const samples = demoMode() ? open.slice(0, 2) : [];

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <h1>{t("heroTitle")}</h1>
          <p className="muted">{t("heroText")}</p>
          <form className="search" role="search" action={`/${locale}/track`}>
            <Icon name="search" />
            <input name="no" type="search" required maxLength={20} autoComplete="off" aria-label={t("lookupHint")} placeholder={t("lookupHint")} />
            <button>{t("lookup")}</button>
          </form>
          {samples.length > 0 && (
            <p className="chips centre">
              <small className="muted">{t("quickTry")}:</small>
              {samples.map((a) => <Link key={a.no} className="chip mono" href={`/${locale}/track?no=${a.no}`}>{a.no}</Link>)}
            </p>
          )}
        </div>
      </section>

      <ServiceDirectory locale={locale} category={category} basePath={`/${locale}`} />

      <section className="band">
        <div className="wrap section">
          <div className="section-head">
            <h2>{t("officeToday")}</h2>
            <Link href={`/${locale}/offices?state=TN`}>{t("allOffices")}</Link>
          </div>
          <ul className="grid">
            <li className="card">
              <strong>{DEMO_OFFICE} · Chennai (Central)</strong>
              <p className="stat">{open.length} <span className="muted">{t("openFiles")}</span></p>
              <p className="stat">{late} <span className="muted">{t("lateFiles")}</span></p>
            </li>
            {samples.map((a) => (
              <li className="card" key={a.no}>
                <span className="mono">{a.no}</span>
                <strong>{serviceName(serviceBySlug(a.service)!, locale)} · {a.vehicle}</strong>
                <p className="muted">{t("stage")}: {currentStage(a, serviceBySlug(a.service)!).role}</p>
                <Link className="button" href={`/${locale}/track?no=${a.no}`}>{t("viewTimeline")}</Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
