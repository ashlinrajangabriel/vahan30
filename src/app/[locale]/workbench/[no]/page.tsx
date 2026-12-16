import { DOC_TYPES, sizeText } from "../../../../lib/domain/documents.ts";
import Link from "next/link";
import { notFound } from "next/navigation";
import { act, respondEscalation } from "../../../actions.ts";
import { Icon } from "../../../../components/icon.tsx";
import { applicantFacts, db, viewedItems } from "../../../../lib/data/store.ts";
import { canRespond, LADDER, levelOf, openEscalation } from "../../../../lib/domain/escalation.ts";
import { serviceBySlug, serviceName } from "../../../../lib/domain/reference.ts";
import { slaState } from "../../../../lib/domain/sla.ts";
import { awaitingConsent, canAct, currentStage, dueAt, eligible, suppliedItems } from "../../../../lib/domain/workflow.ts";
import { translator } from "../../../../lib/i18n/index.ts";
import { currentUser } from "../../../../lib/session-user.ts";

const STAFF = ["clerk", "inspector", "approver", "rto"];
const IDENTITY = { aadhaar: "Aadhaar holder or document route", oci: "OCI cardholder", foreign_resident: "Foreign resident (visa and FRRO)" };

/** Everything an officer needs to decide one file, on one screen. */
export default async function Review({ params, searchParams }: {
  params: Promise<{ locale: string; no: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale, no } = await params;
  const { error } = await searchParams;
  const user = await currentUser();
  if (!user || !STAFF.includes(user.role)) notFound();
  const store = db();
  const app = store.applications.find((a) => a.no === decodeURIComponent(no) && a.office === user.office);
  const service = app && serviceBySlug(app.service);
  if (!app || !service) notFound();
  const t = translator(locale);
  const name = (id: string | null) => store.users.find((u) => u.id === id)?.name ?? id ?? "–";
  const applicant = store.users.find((u) => u.id === app.applicantId);
  const facts = applicant ? applicantFacts(applicant) : null;
  const vehicle = store.vehicles.find((v) => v.regNo === app.vehicle);
  const licence = store.licences.find((l) => l.no === app.vehicle);
  const stock = store.stock.find((v) => v.chassis === app.vehicle);
  const moving = store.otherState.find((v) => v.regNo === app.vehicle);
  const buyerId = app.consents.find((c) => c.party === "buyer")?.userId;
  const buyer = store.users.find((u) => u.id === buyerId);
  const open = app.status === "in_progress";
  const stage = open ? currentStage(app, service) : null;
  const mine = canAct(app, service, user);
  const takeable = !app.assigneeId && eligible(app, service, user);
  const supplied = suppliedItems(app);
  const esc = openEscalation(app);
  const seen = viewedItems(app, user);
  const docsFor = (key: string) => store.documents.filter((d) => d.appNo === app.no && d.key === key);
  const changes = Object.entries(app.request).filter(([k]) => k.startsWith("new_") || k === "buyer_mobile");
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  const hidden = (<><input type="hidden" name="locale" value={locale} /><input type="hidden" name="no" value={app.no} />
    <input type="hidden" name="version" value={app.version} /><input type="hidden" name="from" value="review" /></>);

  return (
    <div className="page">
      <Link className="back" href={`/${locale}/workbench`}><Icon name="arrow" /> Back to queue</Link>
      <div className="page-head">
        <div>
          <h1>{serviceName(service, locale)}</h1>
          <p className="mono">{app.no} · {app.vehicle} · submitted {day(app.submittedAt)}</p>
        </div>
        {stage && (
          <span className={`pill-tag ${slaState(new Date(app.stageStartedAt), stage.slaDays, new Date())}`}>
            {t(`tl_${stage.role}` as never)} · due {dueAt(app, service).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}
          </span>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="layout">
        <div>
          <section className="card">
            <h2 className="step">Applicant and subject</h2>
            <dl className="summary-grid">
              <dt>Applicant</dt><dd>{applicant?.name} · {facts ? IDENTITY[facts.kind] : ""}</dd>
              {vehicle && (<>
                <dt>Vehicle</dt><dd>{vehicle.description} · {vehicle.use} · {vehicle.fuel}</dd>
                <dt>Owner on certificate</dt><dd>{vehicle.ownerName}{vehicle.fatherName ? ` · relation: ${vehicle.fatherName}` : ""}</dd>
                <dt>Address on certificate</dt><dd>{vehicle.address}</dd>
                <dt>Insurance</dt><dd>until {day(vehicle.insuranceUntil)}</dd>
                <dt>Loan</dt><dd>{vehicle.financierId ? name(vehicle.financierId) : "none"}</dd>
              </>)}
              {stock && (<><dt>New vehicle</dt><dd>{stock.model} · chassis {stock.chassis} · engine {stock.engine} · invoice {stock.invoiceNo ?? "none"}</dd></>)}
              {moving && (<><dt>From another state</dt><dd>{moving.model} · {moving.regNo} · NOC {moving.noc ? `to ${moving.noc.to}, ${day(moving.noc.issuedAt)}` : "not issued"}</dd></>)}
              {buyer && (<><dt>Buyer</dt><dd>{buyer.name} · {buyer.profile?.identity === "foreign_resident" ? "foreign resident" : buyer.profile?.identity === "oci" ? "OCI cardholder" : "verified mobile"}{store.aadhaar[buyer.id] ? ` · Aadhaar address: ${store.aadhaar[buyer.id]!.address}` : ""}</dd></>)}
              {!vehicle && !licence && !stock && !moving && (<><dt>Subject</dt><dd>{app.service === "learner-licence" ? `New licence, class ${app.request.class ?? "LMV"}` : app.vehicle}</dd></>)}
              {licence && (<><dt>Licence</dt><dd>{licence.kind === "learner" ? "Learner's licence" : "Driving licence"} {licence.no} · {licence.classes.join(", ")} · valid until {day(licence.validUntil)}</dd></>)}
            </dl>
            {changes.length > 0 && (
              <>
                <h3>Requested</h3>
                <ul className="ready">{changes.map(([k, v]) => <li key={k}><span>{k.replace("new_", "").replace("_", " ")}</span><strong>{v}</strong></li>)}</ul>
              </>
            )}
          </section>

          <section className="card">
            <h2 className="step">Checks</h2>
            <p className="muted">Items marked on record were verified against government systems when the request was made. Verify each item the applicant supplied.</p>
            <form action={act} id="decide">
              {hidden}
              <ul className="ready">
                {app.checks.map((c) => (
                  <li key={c.key} className="check-row">
                    <span>{c.label}<small className="muted"> · {c.detail}</small>
                      {c.doc && (() => {
                        const doc = store.documents.find((d) => d.id === c.doc)!;
                        const earlier = docsFor(c.key).filter((d) => d.id !== doc.id && app.checks.every((x) => x.doc !== d.id));
                        return (
                          <span className="doc-view">
                            {doc.type !== "application/pdf" && <a href={`/api/v1/documents/${doc.id}`} target="_blank" rel="noopener"><img src={`/api/v1/documents/${doc.id}`} alt={c.label} loading="lazy" /></a>}
                            <span>
                              <a className="button secondary" href={`/api/v1/documents/${doc.id}`} target="_blank" rel="noopener">Open {DOC_TYPES[doc.type]}</a>
                              <small className="muted"> {sizeText(doc.size)} · uploaded {day(doc.uploadedAt)} · SHA-256 {doc.sha256.slice(0, 12)}…</small>
                              <small className={seen.includes(c.key) ? "muted" : "flag"}> {seen.includes(c.key) ? "· opened by you" : "· open it before marking it correct"}</small>
                              {earlier.length > 0 && <small className="muted"> · earlier: {earlier.map((d, i) => <a key={d.id} href={`/api/v1/documents/${d.id}`} target="_blank" rel="noopener">version {i + 1}</a>)}</small>}
                              {doc.views.length > 0 && <small className="muted"> · opened {doc.views.length} time(s), last by {name(doc.views.at(-1)!.by)}</small>}
                            </span>
                          </span>
                        );
                      })()}
                    </span>
                    {c.status === "upload" && mine ? (
                      <span className="marks">
                        {app.verified[c.key] && <small className="muted">verified by {name(app.verified[c.key]!)}</small>}
                        <label className="declare"><input type="radio" name={`item_${c.key}`} value="ok" defaultChecked={!!app.verified[c.key]} /> Correct</label>
                        <label className="declare"><input type="radio" name={`item_${c.key}`} value="fix" /> Needs correction</label>
                      </span>
                    ) : (
                      <span className={`pill-tag ${c.status}`}>{c.status === "upload" && app.verified[c.key] ? "Verified" : t(`ck_${c.status}` as never)}</span>
                    )}
                  </li>
                ))}
              </ul>
              {app.consents.length > 0 && (
                <p className="muted">Confirmations: {app.consents.map((c) => `${name(c.userId)} (${c.party}) ${c.givenAt ? "confirmed " + day(c.givenAt) : "pending"}`).join("; ")}</p>
              )}
              {mine && (
                <>
                  <label>{stage?.role === "inspector" ? "Inspection result (required to pass)" : "Note to the applicant (required to return or reject)"}
                    <textarea name="note" maxLength={500} rows={2} />
                  </label>
                  <div className="row">
                    <button name="action" value="forward">{app.stageIndex + 1 === service.stages.length ? "Approve" : "Verify and forward"}</button>
                    <button name="action" value="return">{supplied.length ? "Ask for corrections" : "Return to applicant"}</button>
                    <button name="action" value="reject">Reject</button>
                  </div>
                </>
              )}
            </form>
          </section>
        </div>

        <div>
          <aside className="card">
            <h2 className="step">Who has it</h2>
            <p>{app.assigneeId ? <>Taken by <strong>{name(app.assigneeId)}</strong></> : open ? "Not taken yet" : app.status.replaceAll("_", " ")}</p>
            {takeable && <form action={act}>{hidden}<button name="action" value="claim">Take this file</button></form>}
            {user.role === "rto" && app.assigneeId && open && <form action={act}>{hidden}<button className="button secondary" name="action" value="release">Free for another officer</button></form>}
            {awaitingConsent(app) && <p className="hint">{t("waitingConsent")} {app.consents.filter((c) => !c.givenAt).map((c) => name(c.userId)).join(", ")}</p>}
            {app.returnItems.length > 0 && <p className="hint">Waiting for the applicant to correct: {app.returnItems.join(", ")}</p>}
          </aside>
          {esc && (
            <aside className="card escalation breached">
              <h2 className="step">Escalated</h2>
              <p>Now with {LADDER[levelOf(esc).level]!.title}</p>
              {esc.responses.map((r) => <p key={r.at} className="hint">{LADDER[r.level]!.title}: {r.note}</p>)}
              {canRespond(app, user) && (
                <form action={respondEscalation}>
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="no" value={app.no} /><input type="hidden" name="from" value="workbench" />
                  <label>Action taken<input name="note" required maxLength={500} /></label>
                  <button>Record action</button>
                </form>
              )}
            </aside>
          )}
          {user.role === "rto" && open && !app.outage && (
            <aside className="card">
              <h2 className="step">System outage</h2>
              <form action={act}>{hidden}<label>What was down<input name="note" required maxLength={500} /></label><button name="action" value="outage">Record outage</button></form>
            </aside>
          )}
          <aside className="card">
            <h2 className="step">History</h2>
            <ol className="timeline">
              <li>Submitted · {day(app.submittedAt)}</li>
              {app.history.map((h) => <li key={h.endedAt + h.role}>{t(`act_${h.action}` as never)} · {h.role} · {name(h.actorId)} · {day(h.endedAt)}</li>)}
            </ol>
            {app.note && <p className="hint">Latest note: {app.note}</p>}
          </aside>
        </div>
      </div>
    </div>
  );
}
