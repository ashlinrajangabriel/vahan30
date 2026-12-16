import { notFound } from "next/navigation";
import { caseEvent, decideComplaint, hire, openCase } from "../../actions.ts";
import { db } from "../../../lib/data/store.ts";
import { assess, availableEvents, CASE_RULES, THRESHOLDS } from "../../../lib/domain/performance.ts";
import { currentUser } from "../../../lib/session-user.ts";

export default async function Admin({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  const { error } = await searchParams;
  const user = await currentUser();
  if (!user || !["rto", "vigilance", "hr", "state_admin"].includes(user.role)) notFound();
  const { users, applications, complaints, cases, vacancies } = db();
  const name = (id: string | null) => (id ? users.find((u) => u.id === id)?.name ?? id : "Office (no officer yet)");
  const staff = users.filter((u) => ["clerk", "inspector", "approver"].includes(u.role) && (!user.office || u.office === user.office));
  const hidden = <input type="hidden" name="locale" value={locale} />;

  return (
    <>
      <h1>Administration</h1>
      {error && <p className="error" role="alert">{error}</p>}

      <h2>Performance, last {THRESHOLDS.windowDays} days</h2>
      <div className="scroll">
        <table>
          <thead><tr><th>Officer</th><th>Stages</th><th>Late</th><th>Complaints</th><th>Signal</th></tr></thead>
          <tbody>
            {staff.map((u) => {
              const r = assess(u.id, applications, complaints);
              return (
                <tr key={u.id}>
                  <td>{u.name}{u.active ? "" : " (offboarded)"}</td>
                  <td>{r.stages}</td>
                  <td>{Math.round(r.breachRate * 100)}%</td>
                  <td>{r.confirmed}</td>
                  <td>
                    {r.signal}
                    {user.role === "hr" && u.active && r.signal === "review" && !cases.some((c) => c.officerId === u.id && c.step !== "closed" && c.step !== "offboarded") && (
                      <form className="row" action={openCase}>
                        {hidden}<input type="hidden" name="officerId" value={u.id} />
                        <label>Reason<input name="reason" required maxLength={500} /></label>
                        <button>Open case</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>Complaints</h2>
      {complaints.map((c) => (
        <section className="card" key={c.id}>
          <p><strong>{c.id}</strong> · {name(c.officerId)} · {c.applicationNo} · {c.status}</p>
          <p>{c.text}</p>
          {c.finding && <p className="hint">Finding: {c.finding}</p>}
          {user.role === "vigilance" && c.status === "open" && (
            <form className="row" action={decideComplaint}>
              {hidden}<input type="hidden" name="id" value={c.id} />
              <label>Finding<input name="finding" required maxLength={500} /></label>
              <button name="decision" value="confirmed">Confirm after inquiry</button>
              <button name="decision" value="dismissed">Dismiss</button>
            </form>
          )}
        </section>
      ))}

      <h2>Improvement and disciplinary cases</h2>
      {cases.length === 0 && <p>No cases.</p>}
      {cases.map((c) => (
        <section className="card" key={c.id}>
          <p><strong>{c.id}</strong> · {name(c.officerId)} · {c.step.replaceAll("_", " ")}</p>
          <ol>{c.log.map((l) => <li key={l.at + l.event}>{l.event.replaceAll("_", " ")} · {name(l.by)}: {l.reason}</li>)}</ol>
          {availableEvents(c, user).length > 0 && (
            <form className="row" action={caseEvent}>
              {hidden}<input type="hidden" name="id" value={c.id} />
              <label>Written reason<input name="reason" required maxLength={500} /></label>
              {availableEvents(c, user).map((e) => <button key={e} name="event" value={e}>{CASE_RULES[e].label}</button>)}
            </form>
          )}
        </section>
      ))}

      <h2>Vacancies</h2>
      {vacancies.length === 0 ? <p>No vacancies.</p> : (
        <ul className="list">{vacancies.map((v) => (
          <li key={v.id}>
            {v.role} at {v.office}, opened {v.openedAt.slice(0, 10)} (case {v.caseId}) · {v.filledBy ? `filled by ${name(v.filledBy)}` : "open"}
            {user.role === "hr" && !v.filledBy && (
              <form className="row" action={hire}>{hidden}<input type="hidden" name="id" value={v.id} /><button>Record hire</button></form>
            )}
          </li>
        ))}</ul>
      )}
    </>
  );
}
