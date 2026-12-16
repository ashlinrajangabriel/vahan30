import Link from "next/link";
import { notFound } from "next/navigation";
import { endAllSessions, updateProfile } from "../../actions.ts";
import { Icon } from "../../../components/icon.tsx";
import { db, intakeOffice } from "../../../lib/data/store.ts";
import { serviceBySlug, serviceName } from "../../../lib/domain/reference.ts";
import { translator } from "../../../lib/i18n/index.ts";
import { currentUser, sessionExpiry } from "../../../lib/session-user.ts";

export default async function Profile({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { locale } = await params;
  const { error, saved } = await searchParams;
  const user = await currentUser();
  if (!user?.profile) notFound();
  const t = translator(locale);
  const p = user.profile;
  const vehicles = db().vehicles.filter((v) => v.ownerId === user.id);
  const openApps = db().applications.filter((a) => a.applicantId === user.id && (a.status === "in_progress" || a.status === "with_applicant"));
  const expires = await sessionExpiry();
  const initials = user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  const sources = [
    ["srcRegister", "srcSample", "on_record"],
    [p.identity === "oci" ? "srcOci" : p.identity === "foreign_resident" ? "srcFrro" : "srcIdentity", "srcSimulated", "upload"],
    ["srcDigiLocker", "srcNotConnected", "not_needed"],
  ] as const;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t("profileTitle")}</h1>
          <p>{t("profileIntro")}</p>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {saved && !error && <p className="saved" role="status">{t("saved")}</p>}

      <section className="card identity">
        <span className="avatar" aria-hidden="true">{initials}</span>
        <div>
          <h2>{user.name} <span className="pill-tag upload">{t(p.identity === "oci" ? "idOci" : p.identity === "foreign_resident" ? "idForeign" : "identitySimulated")}</span></h2>
          <span className="mono muted">{user.id.toUpperCase()} · {intakeOffice().code} {intakeOffice().name}{p.nationality && <> · {p.nationality}</>}{p.visaUntil && <> · {t("visaUntil")} {day(p.visaUntil)}</>}</span>
        </div>
        <span className="meta">{vehicles.length} {t("vehiclesCount")}</span>
      </section>

      <div className="layout">
        <div>
          <section className="card">
            <div className="card-head"><h2>{t("contactDetails")}</h2><small className="muted">{t("usedFor")}</small></div>
            <form action={updateProfile}>
              <input type="hidden" name="locale" value={locale} />
              <div className="form-grid">
                <label>{t("fullName")}<input value={user.name} readOnly /><small>{t("fromRegisterNote")}</small></label>
                <label>{t("mobile")}<input name="mobile" type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={14} defaultValue={p.mobile} className="mono" /></label>
                <label className="full">{t("email")}<input name="email" type="email" autoComplete="email" maxLength={254} defaultValue={p.email} /></label>
                <label className="full">{t("postalAddress")}<textarea name="address" required minLength={10} maxLength={200} rows={2} defaultValue={p.address} /><small>{t("addressNote")}</small></label>
              </div>
              <h3>{t("alerts")}</h3>
              <label className="toggle">{t("smsAlerts")}<input type="checkbox" name="sms" defaultChecked={p.alerts.sms} /></label>
              <label className="toggle">{t("emailAlerts")}<input type="checkbox" name="email_alerts" defaultChecked={p.alerts.email} /></label>
              <p className="hint">{t("alertsNote")}</p>
              <div className="row"><button>{t("saveChanges")}</button></div>
            </form>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>{t("linkedVehicles")}</h2>
              <Link className="button secondary" href={`/${locale}/services`}><Icon name="plus" /> {t("newRequest")}</Link>
            </div>
            <p className="muted">{t("vehiclesAuto")}</p>
            {vehicles.length === 0 && <p>{t("noVehicles")}</p>}
            <ul className="vehicles">
              {vehicles.map((v) => {
                const open = openApps.find((a) => a.vehicle === v.regNo);
                return (
                  <li key={v.regNo}>
                    <div className="card-head">
                      <strong className="mono">{v.regNo}</strong>
                      {open ? <span className="pill-tag upload">{t("openRequest")}</span> : <span className="pill-tag on_record">{t("vehicleActive")}</span>}
                    </div>
                    <strong>{v.description}</strong>
                    <small>{v.use} · {v.fuel} · {t("insuranceUntil")} {day(v.insuranceUntil)}</small>
                    {open && <small><Link href={`/${locale}/track?no=${open.no}`}>{open.no} · {serviceName(serviceBySlug(open.service)!, locale)}</Link></small>}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <div>
          <aside className="card">
            <h2 className="step">{t("dataSources")}</h2>
            <ul className="ready">
              {sources.map(([label, state, tone]) => (
                <li key={label}><span>{t(label)}</span><span className={`pill-tag ${tone}`}>{t(state)}</span></li>
              ))}
            </ul>
          </aside>
          <aside className="card">
            <h2 className="step">{t("session")}</h2>
            {expires && (
              <p className="muted">{t("sessionEnds")} <span className="mono">{expires.toLocaleTimeString(locale, { timeStyle: "short", timeZone: "Asia/Kolkata" })}</span></p>
            )}
            <form action={endAllSessions}>
              <input type="hidden" name="locale" value={locale} />
              <button className="danger">{t("signOutEverywhere")}</button>
            </form>
          </aside>
        </div>
      </div>
    </div>
  );
}
