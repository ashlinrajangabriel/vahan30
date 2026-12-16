import { notFound } from "next/navigation";
import { contest, pay } from "../../actions.ts";
import { Icon } from "../../../components/icon.tsx";
import { db } from "../../../lib/data/store.ts";
import { taxStatus } from "../../../lib/domain/dues.ts";
import { translator } from "../../../lib/i18n/index.ts";
import { currentUser } from "../../../lib/session-user.ts";

/** Road tax, challans and toll dues for the person's own vehicles, in one place. */
export default async function Dues({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; receipt?: string }>;
}) {
  const { locale } = await params;
  const q = await searchParams;
  const user = await currentUser();
  if (!user || !["citizen", "dealer"].includes(user.role)) notFound();
  const t = translator(locale);
  const store = db();
  const mine = store.vehicles.filter((v) => v.ownerId === user.id);
  const receipts = store.receipts.filter((r) => r.by === user.id).reverse();
  const shown = q.receipt ? receipts.find((r) => r.no === q.receipt) : undefined;
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  const payButton = (kind: string, regNo: string, ref: string, amount: number) => (
    <form action={pay}>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="vehicle" value={regNo} /><input type="hidden" name="ref" value={ref} />
      <button>{t("payNow")} ₹{amount}</button>
    </form>
  );

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{t("duesTitle")}</h1><p>{t("duesIntro")}</p></div>
      </div>
      {q.error && <p className="error" role="alert">{q.error}</p>}
      {shown && (
        <p className="tip" role="status"><Icon name="check" /> {t("paidReceipt")} <strong className="mono">{shown.no}</strong> · ₹{shown.amount} · {shown.regNo} · {shown.ref}</p>
      )}
      <p className="hint">{t("simulatedPayment")}</p>

      <ul className="grid">
        {mine.map((v) => {
          const tax = taxStatus(v);
          const challans = store.challans.filter((c) => c.regNo === v.regNo && c.status !== "paid");
          const tolls = store.tolls.filter((x) => x.regNo === v.regNo && !x.paid);
          const clear = !tax.due && challans.length === 0 && tolls.length === 0;
          return (
            <li key={v.regNo} className="card">
              <h2 className="step"><Icon name="car" /> <span className="mono">{v.regNo}</span></h2>
              <p className="muted">{v.description} · <span className={`pill-tag ${clear ? "on_record" : "blocked"}`}>{clear ? t("noDues") : t("duesPending")}</span></p>
              <h3>{t("roadTax")}</h3>
              <p>{tax.mode === "lifetime" ? t("lifetimeTax") : `${t("quarterlyTax")} · ${t("paidUntil")} ${day(tax.until)}`}<br /><small className="muted">{tax.note}</small></p>
              {tax.due && tax.mode === "quarterly" && payButton("tax", v.regNo, "quarter", tax.amount + tax.penalty)}
              <h3>{t("challans")}</h3>
              {challans.length === 0 && <p className="muted">{t("noneFound")}</p>}
              <ul className="ready">
                {challans.map((c) => (
                  <li key={c.no} className="check-row">
                    <span><span className="mono">{c.no}</span> · {c.offence} · {day(c.issuedAt)}</span>
                    {c.status === "court" ? <span className="pill-tag blocked">{c.contested ? t("contested") : t("withCourt")}</span> : payButton("challan", v.regNo, c.no, c.amount)}
                    {c.status === "pending" && (
                      <details className="contest">
                        <summary>{t("contestChallan")}</summary>
                        <form action={contest}>
                          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="vehicle" value={v.regNo} /><input type="hidden" name="ref" value={c.no} />
                          <label>{t("contestWhy")}<input name="reason" required maxLength={300} /></label>
                          <button className="button secondary">{t("sendToCourt")}</button>
                        </form>
                      </details>
                    )}
                    {c.contested && <small className="muted">{t("yourGrounds")}: {c.contested}</small>}
                  </li>
                ))}
              </ul>
              <h3>{t("tollDues")}</h3>
              {tolls.length === 0 && <p className="muted">{t("noneFound")}</p>}
              <ul className="ready">
                {tolls.map((x) => (
                  <li key={x.id} className="check-row"><span>{x.plaza} · {day(x.since)}</span>{payButton("toll", v.regNo, x.id, x.amount)}</li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      {mine.length === 0 && <p className="panel">{t("noVehicles")}</p>}

      {receipts.length > 0 && (
        <section className="card">
          <h2 className="step"><Icon name="receipt" /> {t("receipts")}</h2>
          <ul className="ready">{receipts.map((r) => <li key={r.no}><span className="mono">{r.no}</span><span>{r.regNo} · {r.kind} · ₹{r.amount} · {day(r.paidAt)}</span></li>)}</ul>
        </section>
      )}
      <p className="hint">{t("duesBlockNote")}</p>
    </div>
  );
}
