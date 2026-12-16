import { notFound } from "next/navigation";
import { disciplineAction, issueMemoAction, suspensionAction } from "../../actions.ts";
import { Icon } from "../../../components/icon.tsx";
import { db } from "../../../lib/data/store.ts";
import {
  canIssueMemo, canSuspend, chainOf, DISCIPLINE, disciplineEvents, PENALTIES, PENALTY_LABEL, separationDue, suspensionActive, teamOf,
  type DisciplineCase, type DisciplineEvent,
} from "../../../lib/domain/discipline.ts";
import { assess } from "../../../lib/domain/performance.ts";
import type { User } from "../../../lib/domain/types.ts";
import { currentUser } from "../../../lib/session-user.ts";

const STAFF = ["clerk", "inspector", "approver", "rto", "hr", "vigilance", "state_admin"];
/** These roles see the whole organisation; others see their own line and team. */
const WHOLE = ["rto", "hr", "vigilance", "state_admin"];
const EVENT_LABEL: Record<DisciplineEvent, string> = {
  reply: "File my written reply", no_reply: "Record: no reply by the due date", inquiry: "File inquiry report", decide: "Record decision",
  appeal: "Lodge appeal", appeal_allowed: "Appeal allowed", appeal_dismissed: "Appeal dismissed",
};

/** Reporting lines, each officer's standing, and memos, suspensions and decisions. */
export default async function Staff({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  const { error } = await searchParams;
  const user = await currentUser();
  if (!user || !STAFF.includes(user.role)) notFound();
  const store = db();
  const staff = store.users.filter((u) => u.post && u.role !== "checkpost");
  const name = (id: string | null) => store.users.find((u) => u.id === id)?.name ?? "–";
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  const whole = WHOLE.includes(user.role);
  const chain = chainOf(store.users, user.id);
  const team = teamOf(store.users, user.id);
  const visible = new Set([user.id, ...chain.map((u) => u.id), ...team.map((u) => u.id)]);
  const shown = whole ? staff : staff.filter((u) => visible.has(u.id));
  const top = shown.filter((u) => !u.reportsTo || !shown.some((b) => b.id === u.reportsTo));
  const heldBy = (id: string) => store.applications.filter((a) => a.assigneeId === id && a.status === "in_progress").length;
  const openCases = (id: string) => store.discipline.filter((c) => c.officerId === id && !["closed", "separated"].includes(c.step));
  const cases = store.discipline.filter((c) =>
    whole || c.officerId === user.id || c.issuedBy === user.id || team.some((u) => u.id === c.officerId)).toReversed();
  const hidden = <input type="hidden" name="locale" value={locale} />;

  const status = (u: User) => !u.active ? <span className="pill-tag blocked">Left service</span>
    : suspensionActive(u.suspension ?? null) ? <span className="pill-tag blocked">Suspended, review by {day(u.suspension!.reviewBy)}</span>
    : <span className="pill-tag on_record">On duty</span>;

  const node = (u: User): React.ReactNode => {
    const reports = shown.filter((x) => x.reportsTo === u.id);
    const figures = ["clerk", "inspector", "approver"].includes(u.role) ? assess(u.id, store.applications, store.complaints) : null;
    return (
      <li key={u.id}>
        <div className={`org-card${u.id === user.id ? " me" : ""}`}>
          <strong>{u.name}</strong> <small className="muted">{u.post}</small>
          <span className="org-meta">
            {status(u)}
            {heldBy(u.id) > 0 && <small>{heldBy(u.id)} file(s) held</small>}
            {figures && <small>{figures.stages} stages, {Math.round(figures.breachRate * 100)}% late (90 days)</small>}
            {openCases(u.id).length > 0 && <small className="flag">{openCases(u.id).length} open memo(s)</small>}
          </span>
        </div>
        {reports.length > 0 && <ul>{reports.map(node)}</ul>}
      </li>
    );
  };

  const memoable = shown.filter((u) => u.active && canIssueMemo(store.users, user, u));
  const suspendable = shown.filter((u) => canSuspend(store.users, user, u) && !suspensionActive(u.suspension ?? null) &&
    store.discipline.some((c) => c.officerId === u.id && c.severity === "major" && !["closed", "separated"].includes(c.step)));
  const underReview = shown.filter((u) => suspensionActive(u.suspension ?? null) && (user.role === "state_admin" || u.suspension!.by === user.id));

  const caseCard = (c: DisciplineCase) => {
    const events = disciplineEvents(store.users, user, c);
    const due = separationDue(c) && (user.role === "hr" || user.role === "state_admin");
    return (
      <section className="card" key={c.id}>
        <p>
          <strong>{c.id}</strong> · {name(c.officerId)} · {c.severity === "major" ? "Major charge" : "Minor charge"} ·{" "}
          <span className="pill-tag consent">{c.step.replaceAll("_", " ")}</span>
          {c.penalty && <> · {PENALTY_LABEL[c.penalty]}</>}
        </p>
        <p className="muted">Charge: {c.charge} · issued by {name(c.issuedBy)} on {day(c.issuedAt)} · reply due {day(c.replyDue)}</p>
        <ol className="timeline">{c.log.map((l) => <li key={l.at + l.what}>{day(l.at)} · {l.what} · {name(l.by)}: {l.note}</li>)}</ol>
        {events.length > 0 && (
          <form className="row" action={disciplineAction}>
            {hidden}<input type="hidden" name="id" value={c.id} />
            <label>{events.includes("reply") ? "Your reply" : "Written reason"}<input name="note" required minLength={5} maxLength={500} /></label>
            {events.includes("decide") && (
              <label>Decision<select name="penalty" required defaultValue="">
                <option value="" disabled>Choose</option>
                {PENALTIES[c.severity].map((p) => <option key={p} value={p}>{PENALTY_LABEL[p]}</option>)}
              </select></label>
            )}
            {events.map((e) => <button key={e} name="event" value={e}>{EVENT_LABEL[e]}</button>)}
          </form>
        )}
        {due && (
          <form action={disciplineAction}>{hidden}<input type="hidden" name="id" value={c.id} />
            <button name="event" value="enforce">Carry out order: end access, open vacancy</button>
          </form>
        )}
      </section>
    );
  };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Staff and reporting</h1><p>{user.post} · reports to {chain[0]?.name ?? "the state government"}</p></div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="layout">
        <section className="card">
          <h2 className="step"><Icon name="users" /> {whole ? "Organisation" : "Your line and team"}</h2>
          <ul className="org">{top.map(node)}</ul>
          <p className="hint">Post names and reporting lines are samples. Forest checkpost staff report to the forest department.</p>
        </section>
        <aside className="card">
          <h2 className="step"><Icon name="shield" /> How discipline works</h2>
          <ul>
            <li>Anyone above an officer in the reporting chain may issue a minor memo; a major charge memo comes from the office head, vigilance or the state.</li>
            <li>The officer replies in writing within {DISCIPLINE.replyDays} days. A major charge is inquired into by HR, not by whoever issued it.</li>
            <li>The office head decides minor charges for office staff; the state decides major charges, never the person who issued them.</li>
            <li>Suspension is only pending a major charge, releases the officer&apos;s files, and lapses unless reviewed every {DISCIPLINE.suspensionReviewDays} days.</li>
            <li>Removal or dismissal takes effect only after the {DISCIPLINE.appealDays}-day appeal period.</li>
          </ul>
          <p className="hint">Follows the usual pattern of state discipline and appeal rules; periods are samples.</p>
        </aside>
      </div>

      {memoable.length > 0 && (
        <section className="card">
          <h2 className="step"><Icon name="file" /> Issue a memo</h2>
          <form className="row" action={issueMemoAction}>
            {hidden}
            <label>Officer<select name="officer" required>{memoable.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.post}</option>)}</select></label>
            <label>Charge<select name="severity" defaultValue="minor">
              <option value="minor">Minor (memo)</option>
              {["rto", "state_admin", "vigilance"].includes(user.role) && <option value="major">Major (charge memo)</option>}
            </select></label>
            <label>What happened<input name="charge" required minLength={5} maxLength={500} /></label>
            <button>Issue memo</button>
          </form>
        </section>
      )}

      {(suspendable.length > 0 || underReview.length > 0) && (
        <section className="card">
          <h2 className="step"><Icon name="clock" /> Suspension</h2>
          {suspendable.map((u) => (
            <form className="row" action={suspensionAction} key={u.id}>
              {hidden}<input type="hidden" name="officer" value={u.id} />
              <label>Pending charge<select name="case">{store.discipline.filter((c) => c.officerId === u.id && c.severity === "major" && !["closed", "separated"].includes(c.step)).map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}</select></label>
              <label>Why suspend {u.name}<input name="note" required minLength={5} maxLength={500} /></label>
              <button name="what" value="suspend">Suspend</button>
            </form>
          ))}
          {underReview.map((u) => (
            <form className="row" action={suspensionAction} key={u.id}>
              {hidden}<input type="hidden" name="officer" value={u.id} />
              <span>{u.name}: suspended {day(u.suspension!.at)} by {name(u.suspension!.by)}, review by {day(u.suspension!.reviewBy)}</span>
              <label>Review note<input name="note" required minLength={5} maxLength={500} /></label>
              <button name="what" value="extend">Extend 90 days</button>
              <button className="button secondary" name="what" value="revoke">Revoke</button>
            </form>
          ))}
        </section>
      )}

      <h2>Memos and decisions</h2>
      {cases.length === 0 && <p className="muted">None.</p>}
      {cases.map(caseCard)}
    </div>
  );
}
