import { notFound } from "next/navigation";
import { checkpostEvent } from "../../actions.ts";
import { Icon } from "../../../components/icon.tsx";
import { db, todayIST } from "../../../lib/data/store.ts";
import { canEnterNow, passCheck, passState, routeById, ROUTES } from "../../../lib/domain/passes.ts";
import { normaliseVehicle } from "../../../lib/domain/reference.ts";
import { currentUser } from "../../../lib/session-user.ts";

const STATE_LABEL = { expected: "Expected", inside: "Inside", exited: "Out", overstayed: "Overstayed" } as const;
const STATE_TAG = { expected: "upload", inside: "consent", exited: "on_record", overstayed: "blocked" } as const;

/** For forest checkpost staff: look up a vehicle or pass, record entry and exit, and see overstays. */
export default async function Checkpost({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ route?: string; q?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!user || user.role !== "checkpost") notFound();
  const store = db();
  const route = routeById(query.route) ?? ROUTES.find((r) => r.maxMinutes)!;
  const today = todayIST();
  const todays = store.passes.filter((p) => p.route === route.id && p.date === today);
  const term = query.q?.trim().toUpperCase() ?? "";
  const found = term ? todays.find((p) => p.no === term || p.regNo === (normaliseVehicle(term) ?? term)) : undefined;
  const regNo = term && !found ? normaliseVehicle(term) : null;
  const vehicle = store.vehicles.find((v) => v.regNo === (found?.regNo ?? regNo));
  const now = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(11, 16);
  const facts = vehicle ? passCheck(route, vehicle, today, now) : null;
  const exempt = vehicle && route.exemptPrefixes.some((p) => vehicle.regNo.startsWith(p));
  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { timeStyle: "short", timeZone: "Asia/Kolkata" }) : "–");
  const counts = todays.reduce((n, p) => ({ ...n, [passState(route, p)]: (n[passState(route, p)] ?? 0) + 1 }), {} as Record<string, number>);
  const button = (no: string, event: "enter" | "exit", label: string) => (
    <form action={checkpostEvent}>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="route" value={route.id} />
      <input type="hidden" name="pass" value={no} /><button name="event" value={event}>{label}</button>
    </form>
  );

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Checkpost</h1><p>{route.name} · {today}</p></div>
      </div>
      {query.error && <p className="error" role="alert">{query.error}</p>}
      <div className="stats">
        <div className="card"><span className="muted">Passes today</span><p className="stat">{todays.length}</p></div>
        <div className="card"><span className="muted">Inside now</span><p className="stat">{counts.inside ?? 0}</p></div>
        <div className="card"><span className="muted">Overstayed</span><p className="stat">{counts.overstayed ?? 0}</p></div>
      </div>

      <div className="layout">
        <section className="card">
          <h2 className="step"><Icon name="search" /> Look up</h2>
          <form className="row">
            <label>Route<select name="route" defaultValue={route.id}>{ROUTES.filter((r) => r.passNeeded).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            <label>Pass or vehicle number<input name="q" defaultValue={query.q} required maxLength={20} autoCapitalize="characters" /></label>
            <button>Look up</button>
          </form>
          {term && (
            <div className={`verdict ${found || exempt ? (facts?.lines.slice(0, -1).every((l) => l.ok) ? "ok" : "warn") : "stop"}`} role="status">
              <strong>{found ? `Pass ${found.no} for ${found.regNo}` : exempt ? "Exempt registration; no pass needed" : vehicle ? "No pass for today" : "Not on the register"}</strong>
              {found && <p>Booked entry {found.entry}{found.resident ? " · resident quota" : ""} · {STATE_LABEL[passState(route, found)]}</p>}
              {facts && (
                <ul className="ready">
                  {facts.lines.filter((l) => l.label !== "Time window" && l.label !== "Pass").map((l) => (
                    <li key={l.label}><span>{l.label}<small className="muted"> · {l.detail}</small></span><span className={`pill-tag ${l.ok ? "on_record" : "blocked"}`}>{l.ok ? "OK" : "✕"}</span></li>
                  ))}
                </ul>
              )}
              {found && !found.enteredAt && (canEnterNow(route) ? button(found.no, "enter", "Record entry") : <p className="error">Closed for entry now ({route.opens}–{route.closes}{route.maxMinutes ? `, last entry ${route.maxMinutes} minutes before closing` : ""}).</p>)}
              {found && found.enteredAt && !found.exitedAt && button(found.no, "exit", "Record exit")}
            </div>
          )}
        </section>
        <aside className="card">
          <h2 className="step"><Icon name="info" /> Rules</h2>
          <ul>{route.rules.map((r) => <li key={r}>{r}</li>)}</ul>
          {route.maxMinutes && <p className="hint">Vehicles still inside {route.maxMinutes} minutes after entry are flagged as overstayed.</p>}
        </aside>
      </div>

      <section className="card">
        <h2 className="step"><Icon name="file" /> Today&apos;s passes</h2>
        {todays.length === 0 && <p className="muted">None yet.</p>}
        <ul className="ready">
          {todays.map((p) => {
            const state = passState(route, p);
            return (
              <li key={p.no} className="check-row">
                <span><span className="mono">{p.no}</span> · <span className="mono">{p.regNo}</span> · booked {p.entry} · in {time(p.enteredAt)} · out {time(p.exitedAt)}</span>
                <span className={`pill-tag ${STATE_TAG[state]}`}>{STATE_LABEL[state]}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
