import { officesByState, STATES } from "../../../lib/domain/reference.ts";
import { translator } from "../../../lib/i18n/index.ts";

export default async function Offices({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ state?: string }>;
}) {
  const t = translator((await params).locale);
  const { state } = await searchParams;
  const offices = state ? officesByState(state) : undefined;
  return (
    <>
      <h1>{t("offices")}</h1>
      <form className="row panel">
        <label>{t("selectState")}
          <select name="state" defaultValue={state}>
            {STATES.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.offices})</option>)}
          </select>
        </label>
        <button>{t("search")}</button>
      </form>
      {state && !offices && <p>{t("notFound")}</p>}
      {offices && <ul className="grid">{offices.map((o) => <li className="card" key={o.code}><strong>{o.name}</strong><span>{o.code}</span></li>)}</ul>}
    </>
  );
}
