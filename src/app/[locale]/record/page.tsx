import { notFound } from "next/navigation";
import { caseEvent } from "../../actions.ts";
import { db } from "../../../lib/data/store.ts";
import { assess, availableEvents, CASE_RULES } from "../../../lib/domain/performance.ts";
import { currentUser } from "../../../lib/session-user.ts";

/** Lets an officer see the figures held about them and answer any case. */
export default async function MyRecord({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  const { error } = await searchParams;
  const user = await currentUser();
  if (!user || !["clerk", "inspector", "approver"].includes(user.role)) notFound();
  const { applications, complaints, cases } = db();
  const figures = assess(user.id, applications, complaints);
  const mine = cases.filter((c) => c.officerId === user.id);

  return (
    <>
      <h1>My record</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="panel">
        Last 90 days: {figures.stages} stages, {Math.round(figures.breachRate * 100)}% late, {figures.confirmed} confirmed complaints. Signal: {figures.signal}.
      </p>
      {mine.length === 0 && <p>No cases.</p>}
      {mine.map((c) => (
        <section className="card" key={c.id}>
          <p><strong>{c.id}</strong> · {c.step.replaceAll("_", " ")}</p>
          <ol>{c.log.map((l) => <li key={l.at + l.event}>{l.at.slice(0, 10)} · {l.event.replaceAll("_", " ")}: {l.reason}</li>)}</ol>
          {availableEvents(c, user).map((event) => (
            <form className="row" action={caseEvent} key={event}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="from" value="record" />
              <input type="hidden" name="id" value={c.id} />
              <label>Your written reply<input name="reason" required maxLength={500} /></label>
              <button name="event" value={event}>{CASE_RULES[event].label}</button>
            </form>
          ))}
        </section>
      ))}
    </>
  );
}
