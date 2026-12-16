import Link from "next/link";
import { isTranslated, LANGUAGES, translator } from "../../../lib/i18n/index.ts";

export default async function Languages({ params }: { params: Promise<{ locale: string }> }) {
  const t = translator((await params).locale);
  return (
    <>
      <h1>{t("language")}</h1>
      <ul className="grid">
        {LANGUAGES.map((l) => (
          <li key={l.code}>
            <Link className="card" href={`/${l.code}`} lang={l.code}>
              <strong>{l.nativeName}</strong>
              <span>{l.name}{isTranslated(l.code) ? "" : " · pending"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
