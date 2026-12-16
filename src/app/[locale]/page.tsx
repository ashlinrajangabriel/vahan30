import { loadStore } from "../../lib/data/persist.ts";
import Link from "next/link";
import { Icon } from "../../components/icon.tsx";
import { ServiceDirectory } from "../../components/service-directory.tsx";
import { db, intakeOffice } from "../../lib/data/store.ts";
import { serviceBySlug, serviceName } from "../../lib/domain/reference.ts";
import { slaState } from "../../lib/domain/sla.ts";
import { currentStage } from "../../lib/domain/workflow.ts";
import { translator } from "../../lib/i18n/index.ts";
import { demoMode } from "../../lib/security/session.ts";
import { currentUser } from "../../lib/session-user.ts";

export default async function Home({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string; region?: string }>;
}) {
  await loadStore();
  const { locale } = await params;
  const { category, region: regionId } = await searchParams;
  const t = translator(locale);
  const office = intakeOffice();
  const open = db().applications.filter((a) => a.office === office.code && a.status === "in_progress");
  const late = open.filter((a) =>
    slaState(new Date(a.stageStartedAt), currentStage(a, serviceBySlug(a.service)!).slaDays, new Date()) === "breached").length;
  // Applications are private: suggest only ones this visitor may open.
  const user = await currentUser();
  const mayOpen = (a: (typeof open)[number]) => !!user && (a.applicantId === user.id ||
    (!["citizen", "dealer", "leader", "platform_admin", "checkpost", "financier"].includes(user.role) && (user.office === null || user.office === a.office)));
  const samples = demoMode() ? db().applications.filter((a) => a.status === "in_progress" && mayOpen(a)).slice(-2).reverse() : [];
  // "Who is responsible": entries for the region picked and every region above it.
  const { regions, leaders } = db();
  const places = regions.filter((r) => r.status === "active" && r.kind !== "state");
  const place = places.find((r) => r.id === regionId) ?? places.find((r) => r.id === "chennai-city") ?? places[0];
  const above: string[] = [];
  for (let id: string | null = place?.id ?? null; id; id = regions.find((x) => x.id === id)?.parentId ?? null) above.push(id);
  const responsible = leaders.filter((l) => l.status === "active" && (l.level === "union" || (l.regionId && above.includes(l.regionId))));
  const order = { union: 0, state: 1, district: 2, local: 3 } as const;
  const placeName = (id: string | null) => regions.find((r) => r.id === id)?.name ?? t("india");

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
          {demoMode() && !user && <p className="muted centre"><small>{t("trackPrivate")}</small></p>}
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
              <strong>{office.code} · {office.name}</strong>
              <p className="stat">{open.length} <span className="muted">{t("openFiles")}</span></p>
              <p className="stat">{late} <span className="muted">{t("lateFiles")}</span></p>
            </li>
            {samples.map((a) => (
              <li className="card" key={a.no}>
                <span className="mono">{a.no}</span>
                <strong>{serviceName(serviceBySlug(a.service)!, locale)} · {a.vehicle}</strong>
                <p className="muted">{t("stage")}: {t(`tl_${currentStage(a, serviceBySlug(a.service)!).role}` as never)}</p>
                <Link className="button" href={`/${locale}/track?no=${a.no}`}>{t("viewTimeline")}</Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="wrap section" aria-labelledby="who">
        <div className="section-head">
          <h2 id="who">{t("whoResponsible")}</h2>
          <form className="row">
            <label>{t("yourArea")}<select name="region" defaultValue={place?.id}>
              {places.map((r) => <option key={r.id} value={r.id}>{r.name} ({t(`rk_${r.kind}` as never)})</option>)}
            </select></label>
            <button className="button secondary">{t("show")}</button>
          </form>
        </div>
        <p className="muted">{t("whoIntro")}</p>
        <ul className="leaders">
          {responsible.toSorted((a, b) => order[a.level] - order[b.level]).map((l) => (
            <li key={l.id}>
              <span className="level">{t(`lvl_${l.level}` as never)} · {placeName(l.regionId)}</span>
              <p><strong>{l.name ?? t("notSet")}</strong><br /><span className="muted">{l.designation ?? t("notSet")}</span></p>
              <p className="muted">{l.email ? <a href={`mailto:${l.email}`}>{l.email}</a> : `${t("emailContact")}: ${t("notSet")}`}</p>
              {l.source && <small><a href={l.source} rel="noopener noreferrer" target="_blank">{t("officialSource")}</a>{l.checkedOn && ` · ${t("checkedOn")} ${l.checkedOn}`}</small>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
