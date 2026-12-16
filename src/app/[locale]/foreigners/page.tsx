import Link from "next/link";
import { Icon } from "../../../components/icon.tsx";
import { db, DEMO_OFFICE } from "../../../lib/data/store.ts";
import { normaliseVehicle, STATES } from "../../../lib/domain/reference.ts";
import { canDrive, checkRental, statePolicy, type LicenceHeld } from "../../../lib/domain/visitor.ts";
import { translator } from "../../../lib/i18n/index.ts";

const PERSONAS = [
  {
    id: "visiting", title: "Visiting India (under a year)", icon: "globe",
    points: [
      ["Drive with", "Your foreign licence plus an International Driving Permit, for up to one year from arrival. The IDP must come from the country that issued your licence."],
      ["Vehicles", "Rent from a licensed rent-a-cab or rent-a-motorcycle operator. The registration and insurance stay with the operator; check them below before you pay."],
      ["Identity", "Passport and visa. No Aadhaar is needed for anything here."],
      ["Insurance", "Third-party cover is compulsory and is the operator's duty. Ask whether damage to the vehicle itself is covered; insurers may refuse claims if you drive without an IDP."],
    ],
  },
  {
    id: "resident", title: "Living in India on a visa", icon: "home",
    points: [
      ["Drive with", "IDP for the first year; after that, an Indian driving licence (learner's licence, then test) using your passport, visa and address proof."],
      ["Vehicles", "You can buy and register a vehicle in your name. Every service on this portal works for you online."],
      ["Identity", "Passport, visa and FRRO registration, checked against the immigration record. Aadhaar is optional and available after 182 days' stay; it lapses with your visa."],
      ["Keep in mind", "Requests are stopped if your visa or FRRO registration has expired, so renew those first."],
    ],
  },
  {
    id: "oci", title: "OCI cardholder", icon: "users",
    points: [
      ["Drive with", "IDP for the first year; an Indian licence after that, using your OCI card, foreign passport and Indian address proof."],
      ["Vehicles", "You can own, buy, sell and register vehicles like a citizen."],
      ["Identity", "OCI card, checked against the Ministry of Home Affairs record. No FRRO registration needed. If you hold Aadhaar (10-year validity for OCI), it can replace documents for name and address changes."],
      ["Keep in mind", "Keep your address current on the OCI portal and in your profile here."],
    ],
  },
] as const;

export default async function Foreigners({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ licence?: string; entered?: string; vehicle?: string; state?: string }>;
}) {
  const { locale } = await params;
  const q = await searchParams;
  const t = translator(locale);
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
        {PERSONAS.map((p) => (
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
          <h2 className="step"><Icon name="car" /> Check a rental vehicle</h2>
          <p className="muted">Before you pay, check that the vehicle is a licensed rental and its insurance is valid.</p>
          <form className="row">
            <label>Registration number<input name="vehicle" required maxLength={14} defaultValue={q.vehicle} placeholder="TN01RC1111" autoCapitalize="characters" /></label>
            <label>State<select name="state" defaultValue={state}>{STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
            {licence && <input type="hidden" name="licence" value={licence} />}
            {q.entered && <input type="hidden" name="entered" value={q.entered} />}
            <button>{t("check")}</button>
          </form>
          <p className="hint">Try TN01RC1111 (licensed), TN01RC2222 (insurance lapsed) or TN01CD4321 (private car).</p>
          {rental && (
            <div className={`verdict ${rental.verdict}`} role="status">
              <strong>{rental.verdict === "ok" ? "Safe to rent" : rental.verdict === "warn" ? "Check before renting" : "Do not rent"}</strong>
              <ul className="ready">
                {rental.lines.map((l) => (
                  <li key={l.label}><span>{l.label}<small className="muted"> · {l.detail}</small></span>
                    {(() => {
                      const soft = !l.ok && l.label === "State rule" && rental.verdict === "warn";
                      return <span className={`pill-tag ${l.ok ? "on_record" : soft ? "upload" : "blocked"}`}>{l.ok ? "OK" : soft ? "Check" : "Problem"}</span>;
                    })()}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside className="card">
          <h2 className="step"><Icon name="file" /> Can I drive here?</h2>
          <form>
            <label>Licence you hold
              <select name="licence" defaultValue={licence ?? "idp"}>
                <option value="idp">Foreign licence with an IDP</option>
                <option value="home">Foreign licence only</option>
                <option value="indian">Indian driving licence</option>
              </select>
            </label>
            <label>Date you arrived in India<input type="date" name="entered" defaultValue={q.entered} /></label>
            {q.vehicle && <input type="hidden" name="vehicle" value={q.vehicle} />}
            <input type="hidden" name="state" value={state} />
            <div className="row"><button>{t("check")}</button></div>
          </form>
          {drive && (
            <div className={`verdict ${drive.ok ? "ok" : "stop"}`} role="status">
              <strong>{drive.ok ? "Yes" : "Not yet"}{drive.until && drive.ok ? `, until ${date(drive.until)}` : ""}</strong>
              <p>{drive.message}</p>
            </div>
          )}
        </aside>
      </div>

      <section className="card">
        <h2 className="step"><Icon name="shield" /> Insurance and accidents</h2>
        <ul>
          <li>Third-party insurance is compulsory for every vehicle on Indian roads. For a rental it is the operator&apos;s; the check above shows whether it is valid today.</li>
          <li>Damage to the rental itself is covered only if the operator&apos;s policy or your travel insurance includes it. Ask before you sign.</li>
          <li>Carry your passport, licence, IDP and the rental agreement. Police may ask for the vehicle&apos;s registration and insurance; they are also shown here.</li>
          <li>After an accident: call 112, note the other vehicle&apos;s number, and tell the operator, who must inform the insurer.</li>
        </ul>
        <h3>Bringing your own foreign-registered vehicle</h3>
        <p className="muted">Allowed for personal travel under the Non-Transport Vehicles Visiting India Rules, 2022, with its registration (with an English translation), valid insurance for India and customs papers (carnet). It may not carry local passengers or goods.</p>
        <p className="hint">Sources are central rules and advisories; state practice can differ. <Link href={`/${locale}/offices`}>Find your office</Link>.</p>
      </section>
    </div>
  );
}
