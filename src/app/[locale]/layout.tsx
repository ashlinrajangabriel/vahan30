import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { RegisterServiceWorker } from "../../components/register-sw.tsx";
import { isLocale, isTranslated, language, translator } from "../../lib/i18n/index.ts";
import { currentUser } from "../../lib/session-user.ts";
import { demoMode } from "../../lib/security/session.ts";
import "../globals.css";

export const metadata: Metadata = {
  title: "Vahan Services (unofficial prototype)",
  description: "A pro bono prototype of simpler vehicle services. Not a government website.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b4a8b" };

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = translator(locale);
  const user = await currentUser();
  const nav = [["", t("home")], ["/services", t("services")], ["/track", t("track")], ["/offices", t("offices")]];
  if (user && ["clerk", "inspector", "approver", "rto"].includes(user.role)) nav.push(["/workbench", t("workbench")]);
  if (user && ["rto", "vigilance", "hr", "state_admin"].includes(user.role)) nav.push(["/admin", t("admin")]);

  return (
    <html lang={locale} dir={language(locale).dir}>
      <body>
        <a className="skip" href="#main">{t("skip")}</a>
        <p className="notice">{t("prototypeNotice")}</p>
        <header>
          <Link className="brand" href={`/${locale}`}>{t("appName")}</Link>
          <div className="who">
            <Link href={`/${locale}/language`}>{language(locale).nativeName}</Link>
            {demoMode() && <Link href={`/${locale}/demo`}>{user?.name ?? t("demo")}</Link>}
          </div>
        </header>
        <nav aria-label={t("menu")}>
          {nav.map(([path, label]) => <Link key={path} href={`/${locale}${path}`}>{label}</Link>)}
        </nav>
        <main id="main">
          {!isTranslated(locale) && <p className="hint">{t("translationPending")}</p>}
          {children}
        </main>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
