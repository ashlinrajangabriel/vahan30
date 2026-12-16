import { requestPass } from "../../actions.ts";
import { Icon } from "../../../components/icon.tsx";
import { db } from "../../../lib/data/store.ts";
import { availability, isResident, passCheck, routeById, ROUTES, slotOf } from "../../../lib/domain/passes.ts";
import { normaliseVehicle } from "../../../lib/domain/reference.ts";
import { translator } from "../../../lib/i18n/index.ts";
import { currentUser } from "../../../lib/session-user.ts";

/** Forest and hill route passes, checked against the vehicle register. Anyone can check; signed-in drivers can get a pass. */
export default async function Passes({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ route?: string; vehicle?: string; date?: string; entry?: string; error?: string; pass?: string }>;
}) {
  const { locale } = await params;
  const q = await searchParams;
  const t = translator(locale);
  const user = await currentUser();
  const store = db();
  const route = routeById(q.route) ?? ROUTES[0]!;
  const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const date = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : today;
  const entry = q.entry && /^\d{2}:\d{2}$/.test(q.entry) ? q.entry : "09:00";
  const regNo = q.vehicle ? normaliseVehicle(q.vehicle) : null;
  const vehicle = regNo ? store.vehicles.find((v) => v.regNo === regNo) : undefined;
  const result = q.vehicle ? passCheck(route, vehicle, date, entry) : null;
  const mine = user ? store.vehicles.filter((v) => v.ownerId === user.id) : [];
  const resident = regNo ? isResident(route, regNo) : false;
  const room = availability(route, store.passCaps[route.id]!, store.passes, date, entry, resident);
  const left = room.left;
  const slot = slotOf(route, entry);
  const canIssue = !!user && !!vehicle && (vehicle.ownerId === user.id || !!vehicle.rentalLicence) && result?.verdict === "ok" && left !== 0;
  const myPasses = user ? store.passes.filter((p) => p.holderId === user.id).reverse() : [];
  const issued = q.pass ? myPasses.find((p) => p.no === q.pass) : undefined;
  const fmt = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{t("passesTitle")}</h1><p>{t("passesIntro")}</p></div>
      </div>
      {q.error && <p className="error" role="alert">{q.error}</p>}
      {issued && (
        <div className="verdict ok" role="status">
          <strong>{t("passIssued")} <span className="mono">{issued.no}</span></strong>
          <p>{routeById(issued.route)?.name} · <span className="mono">{issued.regNo}</span> · {fmt(issued.date)} · {issued.entry}</p>
          <p className="hint">{t("passShow")}</p>
        </div>
      )}

      <div className="layout">
        <section className="card">
          <h2 className="step"><Icon name="pin" /> {t("routeCheck")}</h2>
          <form>
            <label>{t("route")}<select name="route" defaultValue={route.id}>{ROUTES.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            <div className="row">
              <label>{t("vehicleLabel")}
                <input name="vehicle" required maxLength={14} defaultValue={q.vehicle ?? mine[0]?.regNo} list="my-vehicles" autoCapitalize="characters" />
                <datalist id="my-vehicles">{mine.map((v) => <option key={v.regNo} value={v.regNo}>{v.description}</option>)}</datalist>
              </label>
              <label>{t("travelDate")}<input type="date" name="date" defaultValue={date} min={today} /></label>
              <label>{t("entryTime")}<input type="time" name="entry" defaultValue={entry} /></label>
            </div>
            <div className="row"><button>{t("check")}</button></div>
          </form>
          {result && (
            <div className={`verdict ${result.verdict === "stop" ? "stop" : "ok"}`} role="status">
              <strong>{result.verdict === "ok" ? t("passCanIssue") : result.verdict === "exempt" ? t("passNotNeeded") : t("passCannot")}</strong>
              <ul className="ready">
                {result.lines.map((l) => (
                  <li key={l.label}><span>{l.label}<small className="muted"> · {l.detail}</small></span>
                    <span className={`pill-tag ${l.ok ? "on_record" : "blocked"}`}>{l.ok ? "OK" : "✕"}</span></li>
                ))}
              </ul>
              {canIssue && (
                <form action={requestPass}>
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="route" value={route.id} />
                  <input type="hidden" name="vehicle" value={vehicle!.regNo} /><input type="hidden" name="date" value={date} /><input type="hidden" name="entry" value={entry} />
                  <button className="wide-button"><Icon name="send" /> {t("getPass")}</button>
                </form>
              )}
              {result.verdict === "ok" && (left !== null || slot) && (
                <p className={left === 0 ? "error" : "hint"}>
                  {slot && <>{t("entrySlot")} {slot}{resident ? ` · ${t("residentQuota")}` : ""}. </>}
                  {left === 0 ? t(room.bound === "slot" ? "slotFull" : room.bound === "visitors" ? "visitorsFull" : "passesFull") : left !== null ? `${t("passesLeft")}: ${left}` : ""}
                </p>
              )}
              {result.verdict === "ok" && !user && <p className="hint">{t("signInForPass")}</p>}
            </div>
          )}
        </section>

        <aside className="card">
          <h2 className="step"><Icon name="info" /> {route.name}</h2>
          <p className="muted">{route.authority}</p>
          <ul>{route.rules.map((r) => <li key={r}>{r}</li>)}</ul>
          <p><strong>{t("hours")}:</strong> {route.opens}–{route.closes}{route.maxMinutes ? ` · ${route.maxMinutes} min` : ""}</p>
          <p className="hint">{t("routeToConfirm")}</p>
        </aside>
      </div>

      {myPasses.length > 0 && (
        <section className="card">
          <h2 className="step"><Icon name="file" /> {t("yourPasses")}</h2>
          <ul className="ready">{myPasses.map((p) => <li key={p.no}><span className="mono">{p.no}</span><span>{routeById(p.route)?.name} · {p.regNo} · {fmt(p.date)} {p.entry}</span></li>)}</ul>
        </section>
      )}
    </div>
  );
}
