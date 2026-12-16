import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "../../components/icon.tsx";
import { Nav } from "../../components/nav.tsx";
import { RegisterServiceWorker } from "../../components/register-sw.tsx";
import { DEMO_OFFICE } from "../../lib/data/store.ts";
import { isLocale, isTranslated, language, translator } from "../../lib/i18n/index.ts";
import { currentUser } from "../../lib/session-user.ts";
import { demoMode } from "../../lib/security/session.ts";
import "@fontsource/alata/400.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "@fontsource/spline-sans-mono/500.css";
import "../globals.css";

export const metadata: Metadata = {
  title: "Vahan Services (unofficial prototype)",
  description: "A pro bono prototype of simpler vehicle services. Not a government website.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#002c6a" };

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = translator(locale);
  const user = await currentUser();
  const nav = [
    ["", t("home"), "home"], ["/services", t("services"), "grid"],
    ["/track", t("track"), "track"], ["/offices", t("offices"), "office"],
  ];
  if (user && ["clerk", "inspector", "approver", "rto"].includes(user.role)) nav.push(["/workbench", t("workbench"), "work"]);
  if (user && ["rto", "vigilance", "hr", "state_admin"].includes(user.role)) nav.push(["/admin", t("admin"), "admin"]);

  return (
    <html lang={locale} dir={language(locale).dir}>
      <body>
        <a className="skip" href="#main">{t("skip")}</a>
        <p className="notice"><Icon name="info" /> {t("prototypeNotice")}</p>
        <header className="masthead">
          <div className="wrap">
            <Link className="brand" href={`/${locale}`}>
              <span className="mark"><Icon name="car" /></span>
              <span><strong>{t("appName")}</strong><small>{t("portal")} · {DEMO_OFFICE}</small></span>
            </Link>
            <div className="actions">
              <Link className="pill" href={`/${locale}/language`}><Icon name="globe" /> {language(locale).nativeName}</Link>
              {demoMode() && (
                <Link className="pill accent" href={`/${locale}/demo`}>
                  <Icon name="users" /> {user?.name ?? t("demo")}
                </Link>
              )}
            </div>
          </div>
        </header>
        <Nav label={t("menu")} jurisdiction={`${DEMO_OFFICE} · Chennai (Central)`}
          items={nav.map(([path, label, icon]) => ({ href: `/${locale}${path}`, label: label!, icon: icon! }))} />
        <main id="main">
          {!isTranslated(locale) && <p className="hint">{t("translationPending")}</p>}
          {children}
        </main>
        <footer className="footer">
          <div className="wrap">
            <p>{t("footer")}</p>
            {demoMode() && <Link href={`/${locale}/demo`}>{t("switchRole")}</Link>}
          </div>
        </footer>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
