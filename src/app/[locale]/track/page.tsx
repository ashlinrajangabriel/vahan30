import { act, complain } from "../../actions.ts";
import { CheckList } from "../../../components/check-list.tsx";
import { db } from "../../../lib/data/store.ts";
import { normaliseVehicle, serviceBySlug, serviceName } from "../../../lib/domain/reference.ts";
import { slaState } from "../../../lib/domain/sla.ts";
import { awaitingConsent, currentStage, dueAt } from "../../../lib/domain/workflow.ts";
import { translator } from "../../../lib/i18n/index.ts";
import { demoMode } from "../../../lib/security/session.ts";
import { currentUser } from "../../../lib/session-user.ts";

export default async function Track({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ no?: string; error?: string }>;
}) {
  const { locale } = await params;
  const { no, error } = await searchParams;
  const t = translator(locale);
  const user = await currentUser();
  const query = no?.trim().toUpperCase();
  const vehicle = query ? normaliseVehicle(query) : null;
  const matches = db().applications.filter((a) => a.no === query || a.vehicle === vehicle);
  // A file is visible only to its applicant, the handling office and oversight roles.
  const app = user && matches.reverse().find((a) =>
    a.applicantId === user.id ||
    (user.role !== "citizen" && user.role !== "dealer" && (user.office === null || user.office === a.office)));
  const service = app && serviceBySlug(app.service);
  const complaints = db().complaints.filter((c) => c.applicationNo === app?.no);
  const mine = db().applications.filter((a) => a.applicantId === user?.id).slice(-10).reverse();
  const date = (d: Date) => d.toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <>
      <h1>{t("trackTitle")}</h1>
      <form className="row panel">
        <label>{t("lookupHint")}<input name="no" required maxLength={20} defaultValue={no} /></label>
        <button>{t("search")}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {no && !app && <p className="panel">{t("notFound")}{!user && demoMode() && <> · {t("signInDemo")}</>}</p>}
      {app && service && (
        <section className="card">
          <h2>{app.no} · {serviceName(service, locale)}</h2>
          <p>{app.vehicle} · {t("status")}: <strong>{app.status.replaceAll("_", " ")}</strong></p>
          {app.status === "in_progress" && awaitingConsent(app) && (
            <p><strong>{t("waitingConsent")}</strong> {app.consents.filter((c) => !c.givenAt).map((c) => t(`party_${c.party}`)).join(", ")}</p>
          )}
          {app.status === "in_progress" && !awaitingConsent(app) && (
            <p>
              {t("stage")}: {currentStage(app, service).role} · {t("due")} {date(dueAt(app, service))}{" "}
              <Badge state={slaState(new Date(app.stageStartedAt), currentStage(app, service).slaDays, new Date())} label={t} />
            </p>
          )}
          {app.note && <p>{app.note}</p>}
          {app.checks.length > 0 && (app.applicantId === user?.id || (user?.office === app.office)) && <CheckList checks={app.checks} t={t} />}
          <ol className="timeline">
            <li>{t("act_submitted")} · {date(new Date(app.submittedAt))}</li>
            {app.history.map((h) => <li key={h.endedAt + h.role}>{t(`act_${h.action}`)} · {h.role} · {date(new Date(h.endedAt))}</li>)}
          </ol>
          {app.applicantId === user?.id && app.status === "with_applicant" && (
            <form className="row" action={act}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="from" value="track" />
              <input type="hidden" name="no" value={app.no} />
              <input type="hidden" name="version" value={app.version} />
              <label>{t("reply")}<input name="note" required maxLength={500} /></label>
              <button name="action" value="resubmit">{t("resubmit")}</button>
            </form>
          )}
          {app.applicantId === user?.id && complaints.map((c) => (
            <p key={c.id}>{t("complaint")} {c.id}: <strong>{t(`cs_${c.status}`)}</strong>{c.finding ? ` · ${c.finding}` : ""}</p>
          ))}
          {app.applicantId === user?.id && !complaints.some((c) => c.status === "open") && (
            <form action={complain}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="no" value={app.no} />
              <label>{t("complain")}<textarea name="text" required maxLength={500} /></label>
              <button>{t("complain")}</button>
            </form>
          )}
        </section>
      )}
      {mine.length > 0 && (
        <ul className="list">{mine.map((a) => <li key={a.no}><a href={`?no=${a.no}`}>{a.no}</a> · {a.vehicle} · {a.status.replaceAll("_", " ")}{a.status === "with_applicant" && <> · <strong>{t("needsYou")}</strong></>}</li>)}</ul>
      )}
    </>
  );
}

function Badge({ state, label }: { state: "onTrack" | "atRisk" | "breached"; label: ReturnType<typeof translator> }) {
  return <span className={`badge ${state}`}>{label(state)}</span>;
}
