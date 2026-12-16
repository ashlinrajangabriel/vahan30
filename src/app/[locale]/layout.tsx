import { persistent } from "../../lib/data/persist.ts";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "../../components/icon.tsx";
import { RoleSwitcher } from "../../components/role-switcher.tsx";
import { Nav } from "../../components/nav.tsx";
import { RegisterServiceWorker } from "../../components/register-sw.tsx";
import { db, intakeOffice } from "../../lib/data/store.ts";
import { isLocale, isTranslated, language, translator } from "../../lib/i18n/index.ts";
import { currentUser } from "../../lib/session-user.ts";
import { demoMode } from "../../lib/security/session.ts";
// Noto Sans for text in every script (as in the government's UX4G system); Titillium Web for Latin headings,
// Source Code Pro for numbers. Each file downloads only when the page uses it.
import "@fontsource-variable/noto-sans/wght.css";
import "@fontsource-variable/noto-sans-tamil/wght.css";
import "@fontsource-variable/noto-sans-bengali/wght.css";
import "@fontsource-variable/noto-sans-gujarati/wght.css";
import "@fontsource-variable/noto-sans-telugu/wght.css";
import "@fontsource-variable/noto-sans-kannada/wght.css";
import "@fontsource-variable/noto-sans-malayalam/wght.css";
import "@fontsource-variable/noto-sans-gurmukhi/wght.css";
import "@fontsource-variable/noto-sans-oriya/wght.css";
import "@fontsource-variable/noto-sans-arabic/wght.css";
import "@fontsource/titillium-web/latin-700.css";
import "@fontsource/source-code-pro/latin-500.css";
import "../globals.css";

export const metadata: Metadata = {
  title: "Vahan Services (unofficial prototype)",
  description: "A pro bono prototype of simpler vehicle services. Not a government website.",
  robots: { index: false, follow: false },
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#002c6a" };

/** Each persona sees only the items for their own work. */
function navFor(user: Awaited<ReturnType<typeof currentUser>>, t: ReturnType<typeof translator>): string[][] {
  const role = user?.role;
  if (!role) {
    return [["", t("home"), "home"], ["/services", t("services"), "grid"], ["/track", t("track"), "track"],
      ["/passes", t("passesNav"), "pin"], ["/offices", t("offices"), "office"], ["/foreigners", t("international"), "globe"]];
  }
  if (role === "citizen") {
    return [
      ["/services?category=rc", t("services"), "grid"], ["/services?category=licence", t("licenceNav"), "file"],
      ["/track", t("myApplications"), "track"], ["/dues", t("duesNav"), "receipt"], ["/passes", t("passesNav"), "pin"], ["/consents", t("confirmations"), "check"],
      ...(user.profile?.identity && user.profile.identity !== "aadhaar" ? [["/foreigners", t("international"), "globe"]] : []),
      ["/profile", t("profile"), "users"],
    ];
  }
  if (role === "dealer") {
    return [["/services?category=new", t("dealerDesk"), "plus"], ["/services?category=rc", t("services"), "grid"],
      ["/track", t("myApplications"), "track"], ["/dues", t("duesNav"), "receipt"], ["/consents", t("confirmations"), "check"], ["/profile", t("profile"), "users"]];
  }
  if (role === "financier") return [["/consents", t("confirmations"), "check"]];
  if (role === "checkpost") return [["/checkpost", t("checkpostNav"), "pin"]];
  if (role === "platform_admin") return [["/platform", t("platformNav"), "admin"], ["", t("home"), "home"]];
  if (role === "leader") return [["/insights", t("insightsNav"), "grid"], ["", t("home"), "home"]];
  if (role === "rto") return [["/workbench", t("queue"), "work"], ["/insights", t("insightsNav"), "grid"], ["/admin", t("admin"), "admin"], ["/staff", t("staffNav"), "users"], ["/reports", t("reportsNav"), "grid"]];
  if (role === "approver") return [["/workbench", t("queue"), "work"], ["/record", t("myRecord"), "file"], ["/staff", t("staffNav"), "users"], ["/reports", t("reportsNav"), "grid"]];
  if (["clerk", "inspector"].includes(role)) return [["/workbench", t("queue"), "work"], ["/record", t("myRecord"), "file"], ["/staff", t("staffNav"), "users"]];
  return [["/admin", t("admin"), "admin"], ...(role === "state_admin" || role === "vigilance" ? [["/insights", t("insightsNav"), "grid"]] : []),
    ["/staff", t("staffNav"), "users"], ["/reports", t("reportsNav"), "grid"]];
}

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = translator(locale);
  const user = await currentUser();
  const nav = navFor(user, t);
  const office = intakeOffice();

  return (
    <html lang={locale} dir={language(locale).dir}>
      <body>
        <a className="skip" href="#main">{t("skip")}</a>
        <p className="notice"><Icon name="info" /> {t("prototypeNotice")}</p>
        <header className="masthead">
          <div className="wrap">
            <Link className="brand" href={`/${locale}`}>
              <span className="mark"><Icon name="car" /></span>
              <span><strong>{t("appName")}</strong><small>{t("portal")} · {office.code}</small></span>
            </Link>
            <div className="actions">
              <Link className="pill" href={`/${locale}/language`}><Icon name="globe" /> {language(locale).nativeName}</Link>
              {demoMode() && (
                <RoleSwitcher locale={locale} current={user?.id ?? ""} label={t("demo")} signOut={t("signOut")}
                  users={db().users.filter((u) => !u.sample).map((u) => ({ id: u.id, label: u.name, active: u.active }))} />
              )}
            </div>
          </div>
        </header>
        <Nav label={t("menu")} jurisdiction={`${office.code} · ${office.name}`}
          items={nav.map(([path, label, icon]) => ({ href: `/${locale}${path}`, label: label!, icon: icon! }))} />
        <main id="main">
          {!isTranslated(locale) && <p className="hint">{t("translationPending")}</p>}
          {locale !== "en" && isTranslated(locale) && <p className="hint">{t("draftTranslation")}</p>}
          {children}
        </main>
        <footer className="footer">
          <div className="wrap">
            <p>{t(persistent() ? "footerKept" : "footer")}</p>
          </div>
        </footer>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
