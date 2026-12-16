import { loadStore } from "../../../lib/data/persist.ts";
import Link from "next/link";
import { Icon } from "../../../components/icon.tsx";
import { db, DEMO_OFFICE } from "../../../lib/data/store.ts";
import { normaliseVehicle, STATES } from "../../../lib/domain/reference.ts";
import { canDrive, checkRental, statePolicy, type LicenceHeld } from "../../../lib/domain/visitor.ts";
import { foreignersText } from "../../../lib/i18n/foreigners.ts";
import { translator } from "../../../lib/i18n/index.ts";

export default async function Foreigners({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ licence?: string; entered?: string; vehicle?: string; state?: string }>;
}) {
  await loadStore();
  const { locale } = await params;
  const q = await searchParams;
  const t = translator(locale);
  const x = foreignersText(locale);
  const licence = (["idp", "home", "indian"] as const).find((x) => x === q.licence);
  const entered = q.entered && /^\d{4}-\d{2}-\d{2}$/.test(q.entered) ? new Date(`${q.entered}T00:00:00+05:30`) : null;
  const drive = licence ? canDrive(licence as LicenceHeld, entered) : null;
  const state = STATES.find((s) => s.code === q.state)?.code ?? DEMO_OFFICE.slice(0, 2);
  const regNo = q.vehicle ? normaliseVehicle(q.vehicle) : null;
  const rental = q.vehicle ? checkRental(regNo ? db().vehicles.find((v) => v.regNo === regNo) : undefined, statePolicy(state)) : null;
  const date = (d: Date) => d.toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t("internationalTitle")}</h1>
          <p>{t("internationalIntro")}</p>
        </div>
      </div>

      <ul className="grid">
        {x.personas.map((p) => (
          <li key={p.id} className="card" id={p.id}>
            <h2 className="step"><Icon name={p.icon} /> {p.title}</h2>
            <dl className="persona">
              {p.points.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </li>
        ))}
      </ul>

      <div className="layout">
        <section className="card">
          <h2 className="step"><Icon name="car" /> {x.rentalTitle}</h2>
          <p className="muted">{x.rentalIntro}</p>
          <form className="row">
            <label>{x.reg}<input name="vehicle" required maxLength={14} defaultValue={q.vehicle} placeholder="TN01RC1111" autoCapitalize="characters" /></label>
            <label>{x.state}<select name="state" defaultValue={state}>{STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
            {licence && <input type="hidden" name="licence" value={licence} />}
            {q.entered && <input type="hidden" name="entered" value={q.entered} />}
            <button>{t("check")}</button>
          </form>
          <p className="hint">{x.tryHint}</p>
          {rental && (
            <div className={`verdict ${rental.verdict}`} role="status">
              <strong>{x.verdict[rental.verdict]}</strong>
              <ul className="ready">
                {rental.lines.map((l) => (
                  <li key={l.label}><span>{l.label}<small className="muted"> · {l.detail}</small></span>
                    {(() => {
                      const soft = !l.ok && l.label === "State rule" && rental.verdict === "warn";
                      return <span className={`pill-tag ${l.ok ? "on_record" : soft ? "upload" : "blocked"}`}>{l.ok ? x.okTag : soft ? x.checkTag : x.problemTag}</span>;
                    })()}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside className="card">
          <h2 className="step"><Icon name="file" /> {x.driveTitle}</h2>
          <form>
            <label>{x.licence}
              <select name="licence" defaultValue={licence ?? "idp"}>
                <option value="idp">{x.lic.idp}</option>
                <option value="home">{x.lic.home}</option>
                <option value="indian">{x.lic.indian}</option>
              </select>
            </label>
            <label>{x.arrived}<input type="date" name="entered" defaultValue={q.entered} /></label>
            {q.vehicle && <input type="hidden" name="vehicle" value={q.vehicle} />}
            <input type="hidden" name="state" value={state} />
            <div className="row"><button>{t("check")}</button></div>
          </form>
          {drive && (
            <div className={`verdict ${drive.ok ? "ok" : "stop"}`} role="status">
              <strong>{drive.ok ? x.yes : x.notYet}{drive.until && drive.ok ? (locale === "en" ? `, ${x.until} ${date(drive.until)}` : `, ${date(drive.until)} ${x.until}`) : ""}</strong>
              <p>{drive.message}</p>
            </div>
          )}
        </aside>
      </div>

      <section className="card">
        <h2 className="step"><Icon name="shield" /> {x.insTitle}</h2>
        <ul>{x.ins.map((line) => <li key={line}>{line}</li>)}</ul>
        <h3>{x.ownTitle}</h3>
        <p className="muted">{x.own}</p>
        <p className="hint">{x.sources} <Link href={`/${locale}/offices`}>{x.findOffice}</Link>.</p>
      </section>
    </div>
  );
}
