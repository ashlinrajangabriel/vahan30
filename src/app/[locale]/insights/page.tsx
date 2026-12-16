import { notFound } from "next/navigation";
import { InsightsBoard } from "../../../components/insights-board.tsx";
import { attentionAction, attentionStepAction } from "../../actions.ts";
import { db, insightData } from "../../../lib/data/store.ts";
import { allowedEvents, canSeeInsights, isLeader, overdue, type AttentionNote } from "../../../lib/domain/attention.ts";
import { currentUser } from "../../../lib/session-user.ts";

const STATUS: Record<AttentionNote["status"], [string, string]> = {
  open: ["Awaiting acknowledgement", "atRisk"], acknowledged: ["Acknowledged · report due", "atRisk"],
  answered: ["Action taken report received", "onTrack"], closed: ["Closed", "not_needed"],
};
const EVENT_LABEL = { acknowledge: "Acknowledge", reply: "Send action taken report", close: "Close", escalate: "Escalate up the reporting line" };
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The 360° view for leaders and senior officers, with the attention notes they send and answer. */
export default async function Insights({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!user || !canSeeInsights(user)) notFound();
  const data = insightData(user);
  const s = db();
  const name = (id: string) => s.users.find((u) => u.id === id)?.name ?? id;
  const open = new Set(s.applications.filter((a) => a.status === "in_progress").map((a) => a.no));
  // Leaders see their own notes; addressees theirs; the state head and vigilance see every note.
  const notes = s.attention.filter((n) => user.role === "state_admin" || user.role === "vigilance" || n.raisedBy === user.id
    || n.to === user.id || n.log.some((l) => l.by === user.id)).toReversed();
  const initial = new URLSearchParams(Object.entries(query).filter(([k, v]) => ["node", "dept", "desk", "days"].includes(k) && v) as [string, string][]).toString();

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h1>360° view</h1>
          <p>{user.name} · {data.root.type === "office" ? `office ${data.root.id}` : s.regions.find((r) => r.id === data.root.id)?.name ?? ""} · sample data</p>
        </div>
      </div>
      {query.error && <p className="error" role="alert">{query.error}</p>}
      {query.sent && <p className="panel" role="status">Note {query.sent} sent. It is recorded below.</p>}
      <InsightsBoard data={data} locale={locale} canAsk={isLeader(user)} askAction={isLeader(user) ? attentionAction : undefined} initial={initial} />

      <section className="notes" aria-labelledby="notes" id="notes">
        <h2 id="notes">Attention notes</h2>
        <p className="muted">Acknowledged within 15 days and answered within 15 days of acknowledgement, following the DoPT instructions for letters from MPs and MLAs. An overdue or unsatisfactory reply can be escalated one level up the reporting line.</p>
        {notes.length === 0 && <p className="panel">No notes yet.</p>}
        {notes.map((n) => {
          const [label, tone] = STATUS[n.status];
          const stillOpen = n.files.filter((f) => open.has(f)).length;
          const events = allowedEvents(n, user);
          return (
            <article key={n.id} className="card note">
              <header className="row-between">
                <strong>{n.id} · {n.office ?? s.regions.find((r) => r.id === n.region)?.name ?? "State"}{n.category ? ` · ${n.category}` : ""}</strong>
                <span className={`pill-tag ${overdue(n) ? "breached" : tone}`}>{overdue(n) ? "⚠ Overdue · " : ""}{label}</span>
              </header>
              <p>{n.text}</p>
              <p className="muted">From {name(n.raisedBy)} to <strong>{name(n.to)}</strong> · sent {date(n.raisedAt)}
                {n.status === "open" && ` · acknowledge by ${date(n.ackDue)}`}{n.status === "acknowledged" && n.replyDue && ` · report by ${date(n.replyDue)}`}</p>
              <p className="muted">{n.files.length} late file{n.files.length === 1 ? "" : "s"} listed · <strong>{stillOpen}</strong> still open · {n.files.length - stillOpen} decided since
                {n.files.length > 0 && <> · <span className="mono">{n.files.slice(0, 6).join(", ")}{n.files.length > 6 ? "…" : ""}</span></>}</p>
              <details>
                <summary>Record ({n.log.length})</summary>
                <ol className="log">{n.log.map((l, i) => <li key={i}><strong>{l.what}</strong> · {name(l.by)} · {date(l.at)}{l.note && <><br />{l.note}</>}</li>)}</ol>
              </details>
              {events.length > 0 && (
                <form action={attentionStepAction} className="stack">
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={n.id} />
                  <label>{events.includes("reply") ? "Action taken: what was done, and by when the rest will be cleared" : "Note"}
                    <textarea name="note" rows={2} maxLength={800} /></label>
                  <div className="row">{events.map((e) => <button key={e} name="event" value={e} className={e === "close" || e === "acknowledge" ? "button secondary" : undefined}>{EVENT_LABEL[e]}</button>)}</div>
                </form>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
