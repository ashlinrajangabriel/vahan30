import { notFound } from "next/navigation";
import { Icon } from "../../../components/icon.tsx";
import { db } from "../../../lib/data/store.ts";
import { REPORT_PERIODS, REPORT_ROLES, reportsFor } from "../../../lib/report-data.ts";
import { currentUser } from "../../../lib/session-user.ts";

/** Office figures for supervisors: services, officers, ageing and collections, each downloadable. */
export default async function Reports({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user || !REPORT_ROLES.includes(user.role)) notFound();
  const days = REPORT_PERIODS.includes(Number(query.days)) ? Number(query.days) : 30;
  const r = reportsFor(user, days);
  const name = (id: string | null) => db().users.find((u) => u.id === id)?.name ?? "–";
  const csv = (kind: string) => <a className="button secondary" href={`/api/v1/reports/${kind}.csv?days=${days}`}>Download CSV</a>;
  const pct = (n: number | null) => (n === null ? "–" : `${n}%`);
  const totals = r.services.reduce((t, s) => ({ received: t.received + s.received, decided: t.decided + s.approved + s.rejected, pending: t.pending + s.pending + s.withApplicant }), { received: 0, decided: 0, pending: 0 });

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Reports</h1><p>{r.scope} · last {days} days</p></div>
        <form className="row">
          <label>Period<select name="days" defaultValue={days}>{REPORT_PERIODS.map((d) => <option key={d} value={d}>Last {d} days</option>)}</select></label>
          <button className="button secondary">Show</button>
        </form>
      </div>
      <div className="stats">
        <div className="card"><span className="muted">Received</span><p className="stat">{totals.received}</p></div>
        <div className="card"><span className="muted">Decided</span><p className="stat">{totals.decided}</p></div>
        <div className="card"><span className="muted">Open now</span><p className="stat">{totals.pending}</p></div>
      </div>

      <section className="card">
        <div className="page-head"><h2 className="step"><Icon name="grid" /> By service</h2>{csv("services")}</div>
        <div className="scroll"><table>
          <thead><tr><th>Service</th><th>Received</th><th>Approved</th><th>Rejected</th><th>Open</th><th>With applicant</th><th>On time</th><th>Average days</th><th>Charter days</th></tr></thead>
          <tbody>{r.services.map((s) => <tr key={s.service}><td>{s.name}</td><td>{s.received}</td><td>{s.approved}</td><td>{s.rejected}</td><td>{s.pending}</td><td>{s.withApplicant}</td><td>{pct(s.onTimePercent)}</td><td>{s.averageDays ?? "–"}</td><td>{s.charterDays}</td></tr>)}</tbody>
        </table></div>
        <p className="hint">On time means decided within the citizen charter days, not counting time the file was with the applicant.</p>
      </section>

      <section className="card">
        <div className="page-head"><h2 className="step"><Icon name="users" /> By officer</h2>{csv("officers")}</div>
        <div className="scroll"><table>
          <thead><tr><th>Officer</th><th>Post</th><th>Reports to</th><th>Stages</th><th>Late</th><th>Returned</th><th>Rejected</th><th>Holding</th><th>Confirmed complaints</th></tr></thead>
          <tbody>{r.officers.map((o) => <tr key={o.id}><td>{o.name}</td><td>{o.post}</td><td>{name(o.reportsTo)}</td><td>{o.handled}</td><td>{pct(o.latePercent)}</td><td>{o.returned}</td><td>{o.rejected}</td><td>{o.held}</td><td>{o.complaints}</td></tr>)}</tbody>
        </table></div>
        <p className="hint">Stages affected by a recorded system outage are not counted as late.</p>
      </section>

      <div className="layout">
        <section className="card">
          <div className="page-head"><h2 className="step"><Icon name="clock" /> Open files by age</h2>{csv("ageing")}</div>
          <ul className="ready">{r.ageing.map((a) => <li key={a.band}><span>{a.band}</span><strong>{a.count}</strong></li>)}</ul>
        </section>
        <section className="card">
          <div className="page-head"><h2 className="step"><Icon name="receipt" /> Collections</h2>{csv("collections")}</div>
          <ul className="ready">{r.collections.map((c) => <li key={c.kind}><span>{c.kind} · {c.payments} payment(s)</span><strong>₹{c.amount.toLocaleString("en-IN")}</strong></li>)}</ul>
          <p className="hint">Payments are simulated in this prototype.</p>
        </section>
      </div>
    </div>
  );
}
