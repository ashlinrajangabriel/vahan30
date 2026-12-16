import Link from "next/link";
import { SERVICES, serviceName } from "../lib/domain/reference.ts";
import { translator } from "../lib/i18n/index.ts";
import { currentUser } from "../lib/session-user.ts";
import { Icon } from "./icon.tsx";

export async function ServiceDirectory({ locale, category, basePath }: { locale: string; category?: string; basePath: string }) {
  const t = translator(locale);
  const user = await currentUser();
  // Signed-in applicants see only what they can apply for; visitors see everything.
  const mine = SERVICES.filter((s) => !user || !["citizen", "dealer"].includes(user.role) || s.audience.includes(user.role));
  const cats = [["rc", t("catRc")], ["loan", t("catLoan")], ["new", t("catNew")], ["licence", t("catLicence")]] as const;
  const chips = [[undefined, t("catAll")], ...cats.filter(([c]) => mine.some((s) => s.category === c))] as const;
  const shown = mine.filter((s) => !category || s.category === category);
  const soon = category ? [] : [["receipt", t("soonTax")], ["shield", t("soonPermit")]];

  return (
    <section id="services" className="wrap section">
      <div className="section-head">
        <div><h2>{t("directory")}</h2><p className="muted">{t("directoryHint")}</p></div>
        <div className="chips">
          {chips.map(([value, label]) => (
            <Link key={label} className="chip" scroll={false} aria-current={category === value ? "true" : undefined}
              href={value ? `${basePath}?category=${value}` : basePath}>{label}</Link>
          ))}
        </div>
      </div>
      <ul className="grid">
        {shown.map((s) => (
          <li key={s.slug}>
            <Link className="card service" href={`/${locale}/services/${s.slug}`}>
              <span className="card-top"><span className="tile"><Icon name={s.icon} /></span><Icon name="arrow" /></span>
              <strong>{serviceName(s, locale)}</strong>
              <span className="muted">{s.summary[locale] ?? s.summary.en}</span>
              <span className="tag">{s.stages.reduce((n, x) => n + x.slaDays, 0)} {t("workingDays")}</span>
            </Link>
          </li>
        ))}
        {soon.map(([icon, label]) => (
          <li key={label}>
            <div className="card service soon">
              <span className="card-top"><span className="tile"><Icon name={icon!} /></span></span>
              <strong>{label}</strong>
              <span className="tag">{t("comingSoon")}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
