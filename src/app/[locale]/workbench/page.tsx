import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "../../../lib/data/store.ts";
import { LADDER, levelOf, openEscalation } from "../../../lib/domain/escalation.ts";
import { underAttention } from "../../../lib/domain/attention.ts";
import { serviceBySlug, serviceName } from "../../../lib/domain/reference.ts";
import { slaState } from "../../../lib/domain/sla.ts";
import { currentStage, dueAt, eligible } from "../../../lib/domain/workflow.ts";
import { currentUser } from "../../../lib/session-user.ts";

/** Queue for the officer's own stage, soonest due first. The office head sees the whole office. */
export default async function Workbench({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; view?: string }>;
}) {
  const { locale } = await params;
  const { error, view } = await searchParams;
  const user = await currentUser();
  if (!user || !["clerk", "inspector", "approver", "rto"].includes(user.role)) notFound();
  const store = db();
  const name = (id: string | null) => store.users.find((u) => u.id === id)?.name ?? "–";

  const all = store.applications
    .filter((a) => a.office === user.office && a.status === "in_progress")
    .map((app) => ({ app, service: serviceBySlug(app.service)! }))
    .filter(({ app, service }) => user.role === "rto" || eligible(app, service, user));
  const mineOnly = view === "mine";
  const queue = all
    .filter(({ app }) => !mineOnly || app.assigneeId === user.id)
    // Files on a leader's open attention note come first, then soonest due.
    .sort((a, b) => Number(!!underAttention(store.attention, b.app)) - Number(!!underAttention(store.attention, a.app))
      || dueAt(a.app, a.service).getTime() - dueAt(b.app, b.service).getTime())
    .slice(0, 50);
  const waiting = store.applications.filter((a) => a.office === user.office && a.status === "with_applicant");
  const escalated = all.filter(({ app }) => openEscalation(app)).length;
  const myNotes = store.attention.filter((n) => n.to === user.id && (n.status === "open" || n.status === "acknowledged"));
  const late = all.filter(({ app, service }) => slaState(new Date(app.stageStartedAt), currentStage(app, service).slaDays, new Date()) === "breached").length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{user.role === "rto" ? "Office queue" : "Work queue"}</h1>
          <p>{user.name} · {user.office}</p>
        </div>
      </div>
      <div className="stats">
        <div className="card"><span className="muted">Open</span><p className="stat">{all.length}</p></div>
        <div className="card"><span className="muted">Past the time limit</span><p className="stat">{late}</p></div>
        <div className="card"><span className="muted">Escalated by applicants</span><p className="stat">{escalated}</p></div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {myNotes.length > 0 && (
        <p className="panel warn" role="status">
          {myNotes.length} attention note{myNotes.length === 1 ? "" : "s"} from a leader need{myNotes.length === 1 ? "s" : ""} your {myNotes.some((n) => n.status === "open") ? "acknowledgement" : "action taken report"}.{" "}
          <Link href={`/${locale}/insights#notes`}>Open the notes</Link>
        </p>
      )}
      {user.role !== "rto" && (
        <p className="chips">
          <Link className="chip" aria-current={!mineOnly} href="?">All for my desk</Link>
          <Link className="chip" aria-current={mineOnly} href="?view=mine">Taken by me</Link>
        </p>
      )}
      <ul className="recent">
        {queue.map(({ app, service }) => {
          const stage = currentStage(app, service);
          const state = slaState(new Date(app.stageStartedAt), stage.slaDays, new Date());
          const esc = openEscalation(app);
          return (
            <li key={app.no}>
              <Link href={`/${locale}/workbench/${app.no}`}>
                <span><strong className="mono">{app.no}</strong> · {serviceName(service, locale)} · <span className="mono">{app.vehicle}</span></span>
                <span className={`pill-tag ${state}`}>{state === "breached" ? "Late" : state === "atRisk" ? "At risk" : "On track"}</span>
                <small>
                  {stage.role} · due {dueAt(app, service).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}
                  {" "}· {app.assigneeId ? `taken by ${name(app.assigneeId)}` : "not taken"}
                  {app.consents.some((c) => !c.givenAt) && " · waiting for confirmation"}
                  {esc && ` · escalated to ${LADDER[levelOf(esc).level]!.title}`}
                  {app.outage && " · outage recorded"}
                  {underAttention(store.attention, app) && ` · on attention note ${underAttention(store.attention, app)!.id}`}
                </small>
              </Link>
            </li>
          );
        })}
      </ul>
      {queue.length === 0 && <p className="panel">Nothing is waiting for you.</p>}
      {waiting.length > 0 && (
        <>
          <h2>Waiting for the applicant ({waiting.length})</h2>
          <ul className="list">{waiting.map((a) => <li key={a.no}><Link href={`/${locale}/workbench/${a.no}`}>{a.no}</Link> · {a.vehicle} · {a.returnItems.length ? `to correct: ${a.returnItems.join(", ")}` : a.note}</li>)}</ul>
        </>
      )}
    </div>
  );
}
