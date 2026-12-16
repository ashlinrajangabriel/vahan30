import Link from "next/link";
import { notFound } from "next/navigation";
import { act, respondEscalation } from "../../actions.ts";
import { canRespond, LADDER, levelOf, openEscalation } from "../../../lib/domain/escalation.ts";
import { CheckList } from "../../../components/check-list.tsx";
import { translator } from "../../../lib/i18n/index.ts";
import { db } from "../../../lib/data/store.ts";
import { serviceBySlug, serviceName } from "../../../lib/domain/reference.ts";
import { slaState } from "../../../lib/domain/sla.ts";
import { awaitingConsent, canAct, currentStage, dueAt } from "../../../lib/domain/workflow.ts";
import { currentUser } from "../../../lib/session-user.ts";

export default async function Workbench({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  const { error } = await searchParams;
  const user = await currentUser();
  if (!user || !["clerk", "inspector", "approver", "rto"].includes(user.role)) notFound();

  const t = translator(locale);

  // Soonest due first. Supervisors see the whole office; others see their stage.
  const queue = db().applications
    .filter((a) => a.office === user.office && a.status === "in_progress")
    .map((app) => ({ app, service: serviceBySlug(app.service)! }))
    .filter(({ app, service }) => user.role === "rto" || canAct(app, service, user))
    .sort((a, b) => dueAt(a.app, a.service).getTime() - dueAt(b.app, b.service).getTime())
    .slice(0, 50);

  const waiting = db().applications.filter((a) => a.office === user.office && a.status === "with_applicant");

  return (
    <>
      <h1>Work queue ({queue.length})</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {queue.map(({ app, service }) => {
        const stage = currentStage(app, service);
        const state = slaState(new Date(app.stageStartedAt), stage.slaDays, new Date());
        return (
          <section className="card" key={app.no}>
            <h2>{app.no} · {serviceName(service, locale)}</h2>
            <p>
              {app.vehicle} · {stage.role} · due {dueAt(app, service).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}{" "}
              <span className={`badge ${state}`}>{state === "breached" ? "Escalated" : state === "atRisk" ? "At risk" : "On track"}</span>
            </p>
            {awaitingConsent(app) && <p className="hint">{t("waitingConsent")}</p>}
            {app.checks.length > 0 && <CheckList checks={app.checks} t={t} />}
            {(() => {
              const esc = openEscalation(app);
              if (!esc) return null;
              const lvl = levelOf(esc);
              return (
                <div className="escalation breached">
                  <p><strong>Escalated by the applicant · now with {LADDER[lvl.level]!.title}</strong>{lvl.nextAt && <> · climbs on {lvl.nextAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</>}</p>
                  {esc.responses.map((r) => <p key={r.at} className="hint">{LADDER[r.level]!.title}: {r.note}</p>)}
                  {canRespond(app, user) && (
                    <form className="row" action={respondEscalation}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="from" value="workbench" />
                      <input type="hidden" name="no" value={app.no} />
                      <label>Action taken (shown to the applicant)<input name="note" required maxLength={500} /></label>
                      <button>Record action</button>
                    </form>
                  )}
                </div>
              );
            })()}
            {app.outage && <p className="hint">System outage recorded, not counted against staff: {app.outage}</p>}
            {app.note && <p className="hint">Latest note: {app.note}</p>}
            {user.role === "rto" && !app.outage && (
              <form className="row" action={act}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="no" value={app.no} />
                <input type="hidden" name="version" value={app.version} />
                <label>System outage affecting this file<input name="note" required maxLength={500} /></label>
                <button name="action" value="outage">Record outage</button>
              </form>
            )}
            {canAct(app, service, user) && (
              <form className="row" action={act}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="no" value={app.no} />
                <input type="hidden" name="version" value={app.version} />
                <label>Reason (needed to return or reject)<input name="note" maxLength={500} /></label>
                <button name="action" value="forward">{app.stageIndex + 1 === service.stages.length ? "Approve" : "Forward"}</button>
                <button name="action" value="return">Return</button>
                <button name="action" value="reject">Reject</button>
              </form>
            )}
          </section>
        );
      })}
      {queue.length === 0 && <p className="panel">Nothing is waiting for you.</p>}
      {waiting.length > 0 && (
        <>
          <h2>Waiting for the applicant ({waiting.length})</h2>
          <ul className="list">{waiting.map((a) => <li key={a.no}><Link href={`/${locale}/track?no=${a.no}`}>{a.no}</Link> · {a.vehicle} · {a.note}</li>)}</ul>
        </>
      )}
    </>
  );
}
