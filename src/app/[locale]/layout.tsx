import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "../../components/icon.tsx";
import { RoleSwitcher } from "../../components/role-switcher.tsx";
import { Nav } from "../../components/nav.tsx";
import { RegisterServiceWorker } from "../../components/register-sw.tsx";
import { db, DEMO_OFFICE } from "../../lib/data/store.ts";
import { isLocale, isTranslated, language, translator } from "../../lib/i18n/index.ts";
import { currentUser } from "../../lib/session-user.ts";
import { demoMode } from "../../lib/security/session.ts";
// Noto Sans for text in every script (as in the government's UX4G system); Titillium Web for Latin headings,
// Source Code Pro for numbers. Each file downloads only when the page uses it.
import "@fontsource-variable/noto-sans/wght.css";
import "@fontsource-variable/noto-sans-tamil/wght.css";
import "@fontsource/titillium-web/latin-700.css";
import "@fontsource/source-code-pro/latin-500.css";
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
    ["/track", t("track"), "track"], ["/offices", t("offices"), "office"], ["/foreigners", t("international"), "globe"],
  ];
  if (user && ["citizen", "dealer", "financier"].includes(user.role)) nav.push(["/consents", t("consents"), "check"]);
  if (user?.profile) nav.push(["/profile", t("profile"), "users"]);
  if (user && ["clerk", "inspector", "approver", "rto"].includes(user.role)) nav.push(["/workbench", t("workbench"), "work"]);
  if (user && ["clerk", "inspector", "approver"].includes(user.role)) nav.push(["/record", t("myRecord"), "file"]);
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
                <RoleSwitcher locale={locale} current={user?.id ?? ""} label={t("demo")} signOut={t("signOut")}
                  users={db().users.map((u) => ({ id: u.id, label: u.name, active: u.active }))} />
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
          </div>
        </footer>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
