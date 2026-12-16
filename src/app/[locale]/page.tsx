import Link from "next/link";
import { SERVICES, serviceName } from "../../lib/domain/reference.ts";
import { translator } from "../../lib/i18n/index.ts";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = translator(locale);
  return (
    <>
      <h1>{t("tagline")}</h1>
      <h2>{t("whatDoYouNeed")}</h2>
      <ul className="grid">
        {SERVICES.map((s) => (
          <li key={s.slug}>
            <Link className="card" href={`/${locale}/services/${s.slug}`}>
              <strong>{serviceName(s, locale)}</strong>
              <span>{s.stages.reduce((n, x) => n + x.slaDays, 0)} {t("workingDays")}</span>
            </Link>
          </li>
        ))}
      </ul>
      <h2>{t("trackTitle")}</h2>
      <form className="row" action={`/${locale}/track`}>
        <label>{t("applicationNo")}<input name="no" required maxLength={20} autoComplete="off" /></label>
        <button>{t("search")}</button>
      </form>
    </>
  );
}
