import { DOC_TYPES, isFileItem, sizeText } from "../../../lib/domain/documents.ts";
import Link from "next/link";
import { act, complain, escalateFile } from "../../actions.ts";
import { escalationBlock, LADDER, levelOf, openEscalation } from "../../../lib/domain/escalation.ts";
import { Icon } from "../../../components/icon.tsx";
import { returnedDocument, db } from "../../../lib/data/store.ts";
import { normaliseVehicle, serviceBySlug, serviceName } from "../../../lib/domain/reference.ts";
import { slaState } from "../../../lib/domain/sla.ts";
import type { Application } from "../../../lib/domain/types.ts";
import { awaitingConsent, currentStage, timeline } from "../../../lib/domain/workflow.ts";
import { translator, type MessageKey } from "../../../lib/i18n/index.ts";
import { demoMode } from "../../../lib/security/session.ts";
import { currentUser } from "../../../lib/session-user.ts";

const FILTERS = ["all", "in_progress", "approved"] as const;

export default async function Track({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ no?: string; error?: string; f?: string }>;
}) {
  const { locale } = await params;
  const { no, error, f } = await searchParams;
  const filter = FILTERS.find((x) => x === f) ?? "all";
  const t = translator(locale);
  const user = await currentUser();
  const all = db().applications;
  const mineAll = all.filter((a) => a.applicantId === user?.id).reverse();
  const mine = mineAll.filter((a) => filter === "all" || a.status === filter || (filter === "in_progress" && a.status === "with_applicant"));

  const query = no?.trim().toUpperCase();
  const vehicle = query ? normaliseVehicle(query) : null;
  // A file is visible only to its applicant, the handling office and oversight roles.
  const visible = (a: Application) => !!user && (a.applicantId === user.id ||
    (!["citizen", "dealer", "leader", "platform_admin", "checkpost", "financier"].includes(user.role) && (user.office === null || user.office === a.office)));
  const app = query
    ? [...all].reverse().find((a) => (a.no === query || a.vehicle === vehicle) && visible(a))
    : mine[0];
  const service = app && serviceBySlug(app.service);
  const own = app?.applicantId === user?.id;
  const complaints = db().complaints.filter((c) => c.applicationNo === app?.no);

  const date = (d: Date) => d.toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  const sla = (a: Application) => slaState(new Date(a.stageStartedAt), currentStage(a, serviceBySlug(a.service)!).slaDays, new Date());
  const open = mineAll.filter((a) => a.status === "in_progress" || a.status === "with_applicant");
  const approved = mineAll.filter((a) => a.status === "approved");
  const durations = approved.map((a) => (new Date(a.history.at(-1)!.endedAt).getTime() - new Date(a.submittedAt).getTime()) / 86_400_000);
  const average = durations.length ? (durations.reduce((x, y) => x + y, 0) / durations.length).toFixed(1) : "–";
  const state = app && app.status === "in_progress" && !awaitingConsent(app) ? sla(app) : null;
  const href = (extra: Record<string, string>) => `?${new URLSearchParams({ ...(f && { f }), ...(no && { no }), ...extra })}`;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t("trackTitle")}</h1>
          <p>{t("trackIntro")}</p>
        </div>
        {(user?.role === "citizen" || user?.role === "dealer") && (
          <Link className="button secondary" href={`/${locale}/services`}><Icon name="plus" /> {t("newRequest")}</Link>
        )}
      </div>

      {mineAll.length > 0 && (
        <div className="stats">
          <div className="card"><span className="muted">{t("inProgress")}</span>
            <p className="stat">{open.length} <span className="muted">· {open.filter((a) => a.status === "in_progress" && sla(a) === "onTrack").length} {t("onTrackCount")}</span></p></div>
          <div className="card"><span className="muted">{t("approvedCount")}</span><p className="stat">{approved.length}</p></div>
          <div className="card"><span className="muted">{t("avgTurnaround")}</span><p className="stat">{average} <span className="muted">{t("daysUnit")}</span></p></div>
        </div>
      )}

      <form className="row panel">
        <label>{t("lookupHint")}<input name="no" required maxLength={20} defaultValue={no} placeholder="DEMO-001000 / TN01AB1234" /></label>
        <button><Icon name="search" /> {t("search")}</button>
        {mineAll.length > 0 && (
          <span className="chips">
            {FILTERS.map((x) => (
              <Link key={x} className="chip" aria-current={filter === x} href={`?${new URLSearchParams(x === "all" ? {} : { f: x })}`}>
                {x === "all" ? `${t("filterAll")} (${mineAll.length})` : t(x === "approved" ? "approvedCount" : "inProgress")}
              </Link>
            ))}
          </span>
        )}
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {no && !app && <p className="panel">{user || !demoMode() ? t("notFound") : t("trackPrivate")}</p>}

      <div className="layout">
        <div>
          {app && service && (
            <section className="card">
              <div className="card-head">
                <span><strong className="mono">{app.no}</strong> <span className="vehicle"><span className="mono">{app.vehicle}</span></span></span>
                <span className={`pill-tag ${state ?? app.status}`}>{state ? t(state) : t(`st_${app.status}`)}</span>
              </div>
              <h2>{serviceName(service, locale)}</h2>
              {app.note && <p className="muted">{app.note}</p>}
              <hr />
              <h3>{t("timeline")}</h3>
              <ol className="stages">
                {timeline(app, service).map((s) => (
                  <li key={s.key} className={s.state}>
                    <span className="dot">{s.state === "done" ? "✓" : s.state === "now" ? <Icon name="clock" /> : null}</span>
                    <div>
                      {t(`tl_${s.kind}` as MessageKey)}
                      <small>
                        {s.kind === "consents" && s.waitingFor?.length
                          ? `${t("tl_waiting")}: ${s.waitingFor.map((p) => t(`party_${p}`)).join(", ")}`
                          : s.state === "now" && app.status === "with_applicant" ? t("tl_reply")
                          : s.kind === "decision" && !s.planned ? t(`st_${app.status}`)
                          : s.slaDays ? `${s.slaDays} ${t("tl_slaDays")}` : null}
                      </small>
                    </div>
                    {s.at && <time className="when">{s.planned ? `${s.state === "now" ? t("tl_due") : t("tl_est")} ` : ""}{date(s.at)}</time>}
                  </li>
                ))}
              </ol>
              {app.status === "in_progress" && !awaitingConsent(app) && (() => {
                const stage = currentStage(app, service);
                const steps = timeline(app, service);
                const esc = openEscalation(app);
                const lvl = esc && levelOf(esc);
                const block = escalationBlock(app, service, user);
                return (
                  <div className={`escalation ${state ?? ""}`}>
                    <dl>
                      <dt>{t("deskNow")}</dt><dd>{t(`tl_${stage.role}` as MessageKey)} · {app.office}</dd>
                      <dt>{t("due")}</dt><dd className="mono">{date(steps.find((s) => s.state === "now")!.at!)}</dd>
                      <dt>{t("estDecision")}</dt><dd className="mono">{date(steps.at(-1)!.at!)}</dd>
                    </dl>
                    {esc && lvl ? (
                      <>
                        <p><strong>{t("escalatedTo")}: {LADDER[lvl.level]!.title}</strong>{lvl.nextAt && <> · {t("nextLevelAt")} <span className="mono">{date(lvl.nextAt)}</span></>}</p>
                        <ol className="ladder">
                          {LADDER.map((l, i) => <li key={l.role} className={i < lvl.level ? "done" : i === lvl.level ? "now" : ""}>{l.title}</li>)}
                        </ol>
                        {esc.responses.map((r) => <p key={r.at} className="hint">{LADDER[r.level]!.title}: {r.note} · {date(new Date(r.at))}</p>)}
                      </>
                    ) : own && !block ? (
                      <form action={escalateFile}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="no" value={app.no} />
                        <p>{t("escalateHint")}</p>
                        <button className="danger"><Icon name="arrow" /> {t("escalate")}</button>
                      </form>
                    ) : own ? <p className="hint">{t("escalateLater")}</p> : null}
                  </div>
                );
              })()}
              {app.checks.length > 0 && (own || user?.office === app.office) && (
                <>
                  <h3>{t("checksMade")}</h3>
                  <ul className="ready">
                    {app.checks.map((c) => (
                      <li key={c.key}><span>{c.label}<small className="muted"> · {own && c.doc ? <a href={`/api/v1/documents/${c.doc}`} target="_blank" rel="noopener">{c.detail}</a> : c.detail}</small></span><span className={`pill-tag ${c.status}`}>{t(`ck_${c.status}`)}</span></li>
                    ))}
                  </ul>
                </>
              )}
              {app.history.length > 0 && (
                <details>
                  <summary className="field-label">{t("activity")}</summary>
                  <ol className="timeline">
                    <li>{t("act_submitted")} · {date(new Date(app.submittedAt))}</li>
                    {app.history.map((h) => <li key={h.endedAt + h.role}>{t(`act_${h.action}`)} · {t(`tl_${h.role}` as MessageKey)} · {date(new Date(h.endedAt))}</li>)}
                  </ol>
                </details>
              )}
              {own && app.status === "with_applicant" && app.returnItems.filter(isFileItem).map((k) => {
                const doc = returnedDocument(app, k);
                return (
                  <form key={k} className="upload" action="/api/v1/documents" method="post" encType="multipart/form-data">
                    <span className="field-label">{t("newDocument")}: {app.checks.find((c) => c.key === k)?.label ?? k}</span>
                    {doc && <p className="doc-line"><a href={`/api/v1/documents/${doc.id}`} target="_blank" rel="noopener">{doc.name}</a> · {DOC_TYPES[doc.type]} · {sizeText(doc.size)}</p>}
                    <input type="hidden" name="locale" value={locale} /><input type="hidden" name="app" value={app.no} /><input type="hidden" name="key" value={k} />
                    <input type="file" name="file" accept="application/pdf,image/jpeg,image/png" required aria-label={k} />
                    <button className="button secondary">{doc ? t("replaceFile") : t("uploadFile")}</button>
                  </form>
                );
              })}
              {own && app.status === "with_applicant" && (
                <form className="row" action={act}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="from" value="track" />
                  <input type="hidden" name="no" value={app.no} />
                  <input type="hidden" name="version" value={app.version} />
                  {app.returnItems.filter((k) => !isFileItem(k)).map((k) => (
                    <label key={k}>{t("correct")}: {app.checks.find((c) => c.key === k)?.label ?? k}
                      <input name={`val_${k}`} required maxLength={k === "new_address" ? 200 : 60} defaultValue={app.request[k]} />
                    </label>
                  ))}
                  <label>{t("reply")}<input name="note" required maxLength={500} /></label>
                  <button name="action" value="resubmit">{t("resubmit")}</button>
                </form>
              )}
              {own && (app.status === "in_progress" || app.status === "with_applicant") && (
                <form action={act}>
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="from" value="track" />
                  <input type="hidden" name="no" value={app.no} /><input type="hidden" name="version" value={app.version} />
                  <button className="button secondary" name="action" value="withdraw">{t("withdraw")}</button>
                </form>
              )}
              {own && complaints.map((c) => (
                <p key={c.id}>{t("complaint")} {c.id}: <strong>{t(`cs_${c.status}`)}</strong>{c.finding ? ` · ${c.finding}` : ""}</p>
              ))}
              {own && !complaints.some((c) => c.status === "open") && (
                <form action={complain}>
                  <hr />
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="no" value={app.no} />
                  <label>{t("complain")}<textarea name="text" required maxLength={500} /></label>
                  <button>{t("complain")}</button>
                </form>
              )}
            </section>
          )}
        </div>
        {mine.length > 0 && (
          <aside className="card">
            <div className="card-head"><h2>{t("recent")}</h2><span className="muted">{mine.length}</span></div>
            <ul className="recent">
              {mine.slice(0, 10).map((a) => (
                <li key={a.no}>
                  <Link href={href({ no: a.no })} aria-current={a.no === app?.no}>
                    <span><strong className="mono">{a.no}</strong> · <span className="mono">{a.vehicle}</span></span>
                    <span className={`pill-tag ${a.status}`}>{t(`st_${a.status}`)}</span>
                    <small>{serviceName(serviceBySlug(a.service)!, locale)}</small>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}
