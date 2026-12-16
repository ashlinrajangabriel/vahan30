import { notFound } from "next/navigation";
import Link from "next/link";
import { caseEvent, decideComplaint, hire, openCase, respondEscalation, updatePassCap } from "../../actions.ts";
import { ROUTES } from "../../../lib/domain/passes.ts";
import { canRespond, LADDER, levelOf, openEscalation } from "../../../lib/domain/escalation.ts";
import { db, passesLeft } from "../../../lib/data/store.ts";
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
  const { users, applications, complaints, cases, vacancies, passCaps, capLog } = db();
  const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const name = (id: string | null) => (id ? users.find((u) => u.id === id)?.name ?? id : "Office (no officer yet)");
  const staff = users.filter((u) => ["clerk", "inspector", "approver"].includes(u.role) && (!user.office || u.office === user.office));
  const hidden = <input type="hidden" name="locale" value={locale} />;

  return (
    <>
      <h1>Administration</h1>
      {error && <p className="error" role="alert">{error}</p>}

      <h2>Escalated files</h2>
      {(() => {
        const open = applications.filter((a) => openEscalation(a) && (!user.office || a.office === user.office));
        if (open.length === 0) return <p>No open escalations.</p>;
        return open.map((a) => {
          const esc = openEscalation(a)!;
          const lvl = levelOf(esc);
          return (
            <section className="card" key={a.no}>
              <p>
                <Link href={`/${locale}/track?no=${a.no}`}><strong className="mono">{a.no}</strong></Link> · {a.office} · stage {a.stageIndex + 1}
                {" "}· now with <strong>{LADDER[lvl.level]!.title}</strong>
                {lvl.nextAt ? <> · climbs on {lvl.nextAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</> : <> · top level</>}
              </p>
              <ol className="ladder">
                {LADDER.map((l, i) => <li key={l.role} className={i < lvl.level ? "done" : i === lvl.level ? "now" : ""}>{l.title}</li>)}
              </ol>
              {esc.responses.map((r) => <p key={r.at} className="hint">{LADDER[r.level]!.title} ({name(r.by)}): {r.note}</p>)}
              {canRespond(a, user) && (
                <form className="row" action={respondEscalation}>
                  {hidden}<input type="hidden" name="no" value={a.no} />
                  <label>Action taken (shown to the applicant)<input name="note" required maxLength={500} /></label>
                  <button>Record action</button>
                </form>
              )}
            </section>
          );
        });
      })()}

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

      {["state_admin", "rto"].includes(user.role) && (
        <section id="pass-limits">
          <h2>Travel pass limits</h2>
          <p className="muted">Passes per day for each route. Blank means no limit. Weekend figures apply on Saturday and Sunday.</p>
          <ul className="list">
            {ROUTES.filter((r) => r.passNeeded).map((r) => {
              const cap = passCaps[r.id]!;
              const left = passesLeft(r.id, today);
              return (
                <li key={r.id}>
                  <strong>{r.name}</strong> · weekday {cap.weekday ?? "no limit"} · weekend {cap.weekend ?? "no limit"}
                  {r.slotMinutes && <> · per {r.slotMinutes}-minute slot {cap.perSlot ?? "no limit"}</>}
                  {r.residentPrefixes.length > 0 && <> · kept for residents ({r.residentPrefixes.join(", ")}) {cap.residentReserve}</>}
                  {" "}· left today {left ?? "no limit"}
                  {user.role === "state_admin" && (
                    <form className="row" action={updatePassCap}>
                      {hidden}<input type="hidden" name="route" value={r.id} />
                      <label>Weekday<input name="weekday" type="number" min={0} max={100000} defaultValue={cap.weekday ?? ""} /></label>
                      <label>Weekend<input name="weekend" type="number" min={0} max={100000} defaultValue={cap.weekend ?? ""} /></label>
                      {r.slotMinutes && <label>Per slot<input name="perSlot" type="number" min={0} max={100000} defaultValue={cap.perSlot ?? ""} /></label>}
                      {r.residentPrefixes.length > 0 && <label>For residents<input name="residentReserve" type="number" min={0} max={100000} defaultValue={cap.residentReserve} /></label>}
                      <label>Reason<input name="reason" required maxLength={300} /></label>
                      <button>Save limits</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
          {capLog.length > 0 && (
            <ol>{capLog.slice().reverse().map((c) => <li key={c.at + c.route}>{c.at.slice(0, 10)} · {ROUTES.find((r) => r.id === c.route)?.name}: weekday {c.cap.weekday ?? "no limit"}, weekend {c.cap.weekend ?? "no limit"}{c.cap.perSlot !== null ? `, per slot ${c.cap.perSlot}` : ""}{c.cap.residentReserve ? `, residents ${c.cap.residentReserve}` : ""} · {name(c.by)}: {c.reason}</li>)}</ol>
          )}
        </section>
      )}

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
