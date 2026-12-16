"use server";

import type { DisciplineEvent } from "../lib/domain/discipline.ts";
import type { Change, LeaderLevel, RegionKind } from "../lib/domain/platform.ts";
import { loadStore, transact } from "../lib/data/persist.ts";
import { sizeText } from "../lib/domain/documents.ts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { attentionStep, raiseAttention, contestChallan, db, decide, propose, withdrawProposal, disciplineStep, enforceSeparation, memo, reviewSuspended, suspendOfficer, returnedDocument, viewedItems, fillVacancy, findUser, issuePass, offboard, payDue, recordCheckpost, setPassCap, saveApplication, saveProfile, signOutEverywhere, submitApplication } from "../lib/data/store.ts";
import { advanceCase, assess, type CaseEvent } from "../lib/domain/performance.ts";
import { normaliseVehicle, serviceBySlug, SERVICES } from "../lib/domain/reference.ts";
import { escalate, respond } from "../lib/domain/escalation.ts";
import { QUESTIONS } from "../lib/domain/requirements.ts";
import { RuleError, type Role, type User } from "../lib/domain/types.ts";
import { claim, markOutage, withdraw, release, respondConsent, transition, type Action } from "../lib/domain/workflow.ts";
import { DEFAULT_LOCALE, isLocale } from "../lib/i18n/index.ts";
import { demoMode, issueSession, SESSION_COOKIE, SESSION_SECONDS } from "../lib/security/session.ts";
import { currentUser } from "../lib/session-user.ts";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").slice(0, 600);
const localeOf = (form: FormData) => (isLocale(field(form, "locale")) ? field(form, "locale") : DEFAULT_LOCALE);

/** Runs a signed-in action and returns to `back`, showing rule errors to the user. */
async function run(form: FormData, back: string, work: (actor: User) => string | void) {
  const locale = localeOf(form);
  let target = back;
  try {
    // Each change runs on the latest saved data and is saved before the redirect.
    target = (await transact(async () => {
      const actor = await currentUser();
      if (!actor) return null;
      return work(actor) || back;
    })) ?? `/demo`;
  } catch (error) {
    if (!(error instanceof RuleError)) throw error;
    target = `${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(error.message)}`;
  }
  revalidatePath(`/${locale}`, "layout");
  redirect(`/${locale}${target}`);
}

const landing = (role: Role) =>
  role === "leader" ? "/insights" : role === "platform_admin" ? "/platform" : role === "checkpost" ? "/checkpost" : role === "citizen" ? "/track" : role === "dealer" ? "/services?category=new" : role === "financier" ? "/consents" : ["clerk", "inspector", "approver", "rto"].includes(role) ? "/workbench" : "/admin";

export async function switchUser(form: FormData) {
  const locale = localeOf(form);
  const jar = await cookies();
  await loadStore();
  const user = demoMode() ? findUser(field(form, "userId")) : undefined;
  if (user) {
    jar.set(SESSION_COOKIE, issueSession(user.id), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_SECONDS, path: "/",
    });
  } else {
    jar.delete(SESSION_COOKIE);
  }
  revalidatePath(`/${locale}`, "layout");
  // Applicants stay on the service they were reading; everyone else lands on their own screen.
  const path = field(form, "path");
  const service = SERVICES.find((x) => path === `/${locale}/services/${x.slug}`);
  if (!user) redirect(`/${locale}`);
  if (service && landing(user.role) === "/track") redirect(`/${locale}/services/${service.slug}`);
  redirect(`/${locale}${landing(user.role)}`);
}

export async function apply(form: FormData) {
  const slug = field(form, "service");
  if (!serviceBySlug(slug)) redirect(`/${localeOf(form)}/services`);
  await run(form, `/services/${slug}`, (actor) => {
    // A registration number, chassis number or licence number; ownership is checked against the records.
    const raw = field(form, "vehicle").toUpperCase();
    const vehicle = serviceBySlug(slug)!.subject === "vehicle" ? normaliseVehicle(raw) : /^[A-Z0-9-]{4,24}$/.test(raw) ? raw : null;
    if (!vehicle) throw new RuleError("Choose what this request is about.");
    const answers = Object.fromEntries((QUESTIONS[slug] ?? []).map((q) => [q.name, field(form, q.name)]));
    const references = Object.fromEntries([...form.keys()].filter((k) => k.startsWith("ref_")).map((k) => [k.slice(4), field(form, k)]));
    return `/track?no=${submitApplication(actor, slug, vehicle, answers, references).no}`;
  });
}

export async function act(form: FormData) {
  const no = field(form, "no");
  const from = field(form, "from");
  const back = from === "track" ? `/track?no=${encodeURIComponent(no)}` : from === "review" ? `/workbench/${encodeURIComponent(no)}` : "/workbench";
  await run(form, back, (actor) => {
    const app = db().applications.find((a) => a.no === no);
    const service = app && serviceBySlug(app.service);
    if (!app || !service) throw new RuleError("Application not found.");
    const action = field(form, "action");
    const expectedVersion = Number(field(form, "version"));
    if (expectedVersion !== app.version) throw new RuleError("The file changed. Reload and try again.");
    if (action === "outage") return void saveApplication(markOutage(app, actor, field(form, "note"), expectedVersion));
    if (action === "withdraw") return void saveApplication(withdraw(app, actor, expectedVersion));
    if (action === "claim") return void saveApplication(claim(app, service, actor));
    if (action === "release") return void saveApplication(release(app, actor));
    // Each supplied item is marked correct or "needs correction" on the review page.
    const marks = app.checks.filter((c) => c.status === "upload").map((c) => [c.key, field(form, `item_${c.key}`)] as const);
    const values = Object.fromEntries(app.returnItems.map((k) => [k, field(form, `val_${k}`)]));
    const docs = Object.fromEntries(app.returnItems.flatMap((k) => {
      const d = returnedDocument(app, k);
      return d ? [[k, { id: d.id, label: `${d.name} (${sizeText(d.size)})` }]] : [];
    }));
    saveApplication(transition(app, service, actor, {
      action: action as Action, note: field(form, "note"), expectedVersion,
      verified: marks.filter(([, m]) => m === "ok").map(([k]) => k),
      items: marks.filter(([, m]) => m === "fix").map(([k]) => k),
      values, docs, viewed: viewedItems(app, actor),
    }));
    // After acting, officers go back to their queue.
    if (from === "review" && action !== "claim") return "/workbench";
  });
}

export async function updateProfile(form: FormData) {
  await run(form, "/profile", (actor) => {
    saveProfile(actor, { mobile: field(form, "mobile"), email: field(form, "email"), address: field(form, "address"),
      sms: form.get("sms") === "on", email_alerts: form.get("email_alerts") === "on" });
    return "/profile?saved=1";
  });
}

export async function endAllSessions(form: FormData) {
  await transact(async () => {
    const actor = await currentUser();
    if (actor) signOutEverywhere(actor);
  });
  (await cookies()).delete(SESSION_COOKIE);
  revalidatePath(`/${localeOf(form)}`, "layout");
  redirect(`/${localeOf(form)}`);
}

export async function escalateFile(form: FormData) {
  const no = field(form, "no");
  await run(form, `/track?no=${encodeURIComponent(no)}`, (actor) => {
    const app = db().applications.find((a) => a.no === no);
    const service = app && serviceBySlug(app.service);
    if (!app || !service) throw new RuleError("Application not found.");
    saveApplication(escalate(app, service, actor));
  });
}

export async function respondEscalation(form: FormData) {
  const back = field(form, "from") === "workbench" ? "/workbench" : "/admin";
  await run(form, back, (actor) => {
    const app = db().applications.find((a) => a.no === field(form, "no"));
    if (!app) throw new RuleError("Application not found.");
    saveApplication(respond(app, actor, field(form, "note")));
  });
}

export async function consent(form: FormData) {
  await run(form, "/consents", (actor) => {
    const app = db().applications.find((a) => a.no === field(form, "no"));
    if (!app) throw new RuleError("Application not found.");
    saveApplication(respondConsent(app, actor, field(form, "decision") === "accept", Number(field(form, "version"))));
  });
}

export async function complain(form: FormData) {
  const no = field(form, "no");
  await run(form, `/track?no=${encodeURIComponent(no)}`, (actor) => {
    const store = db();
    const app = store.applications.find((a) => a.no === no && a.applicantId === actor.id);
    const text = field(form, "text").trim();
    if (!app) throw new RuleError("Application not found.");
    const officerId = app.history.findLast((h) => h.action !== "resubmit")?.actorId ?? null;
    if (!text) throw new RuleError("Describe the problem.");
    if (store.complaints.some((c) => c.applicationNo === no && c.status === "open")) {
      throw new RuleError("A complaint on this file is already open.");
    }
    store.complaints.push({ id: `C${store.complaints.length + 1}`, officerId, applicationNo: no,
      raisedBy: actor.id, text, status: "open", decidedBy: null, finding: null });
  });
}

export async function decideComplaint(form: FormData) {
  await run(form, "/admin", (actor) => {
    if (actor.role !== "vigilance") throw new RuleError("Only the vigilance officer decides complaints.");
    const c = db().complaints.find((x) => x.id === field(form, "id") && x.status === "open");
    if (!c) throw new RuleError("Complaint not open.");
    const finding = field(form, "finding").trim();
    if (!finding) throw new RuleError("Record what the inquiry found.");
    c.finding = finding.slice(0, 500);
    c.status = field(form, "decision") === "confirmed" ? "confirmed" : "dismissed";
    c.decidedBy = actor.id;
  });
}

export async function openCase(form: FormData) {
  await run(form, "/admin", (actor) => {
    if (actor.role !== "hr") throw new RuleError("Only HR can open a case.");
    const store = db();
    const officerId = field(form, "officerId");
    const reason = field(form, "reason").trim();
    if (!findUser(officerId)) throw new RuleError("Unknown officer.");
    if (assess(officerId, store.applications, store.complaints).signal !== "review") {
      throw new RuleError("The review threshold has not been met.");
    }
    if (!reason) throw new RuleError("A written reason is required.");
    if (store.cases.some((c) => c.officerId === officerId && c.step !== "closed" && c.step !== "offboarded")) {
      throw new RuleError("A case already exists.");
    }
    store.cases.push({ id: `P${store.cases.length + 1}`, officerId, step: "review", openedBy: actor.id,
      orderedAt: null, log: [{ at: new Date().toISOString(), by: actor.id, event: "open", reason }] });
  });
}

export async function hire(form: FormData) {
  await run(form, "/admin", (actor) => {
    if (actor.role !== "hr") throw new RuleError("Only HR can record a hire.");
    fillVacancy(field(form, "id"));
  });
}

export async function caseEvent(form: FormData) {
  await run(form, field(form, "from") === "record" ? "/record" : "/admin", (actor) => {
    const store = db();
    const i = store.cases.findIndex((c) => c.id === field(form, "id"));
    if (i < 0) throw new RuleError("Case not found.");
    const event = field(form, "event") as CaseEvent;
    store.cases[i] = advanceCase(store.cases[i]!, actor, event, field(form, "reason"));
    if (event === "offboard") offboard(store.cases[i]!.id);
  });
}

export async function pay(form: FormData) {
  await run(form, "/dues", (actor) => {
    const kind = field(form, "kind");
    if (kind !== "tax" && kind !== "challan" && kind !== "toll") throw new RuleError("Unknown payment.");
    const receipt = payDue(actor, kind, field(form, "vehicle"), field(form, "ref"));
    return `/dues?receipt=${receipt.no}`;
  });
}

export async function requestPass(form: FormData) {
  const params = new URLSearchParams({ route: field(form, "route"), vehicle: field(form, "vehicle"), date: field(form, "date"), entry: field(form, "entry") });
  await run(form, `/passes?${params}`, (actor) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(field(form, "date")) || !/^\d{2}:\d{2}$/.test(field(form, "entry"))) throw new RuleError("Give a date and entry time.");
    const pass = issuePass(actor, field(form, "route"), normaliseVehicle(field(form, "vehicle")) ?? "", field(form, "date"), field(form, "entry"));
    return `/passes?pass=${pass.no}`;
  });
}

export async function updatePassCap(form: FormData) {
  await run(form, "/admin", (actor) => {
    const num = (name: string) => (field(form, name) === "" ? null : Number(field(form, name)));
    setPassCap(actor, field(form, "route"), { weekday: num("weekday"), weekend: num("weekend"), perSlot: num("perSlot"), residentReserve: num("residentReserve") ?? 0 }, field(form, "reason"));
  });
}

export async function checkpostEvent(form: FormData) {
  const back = `/checkpost?route=${encodeURIComponent(field(form, "route"))}`;
  await run(form, back, (actor) => {
    const event = field(form, "event");
    if (event !== "enter" && event !== "exit") throw new RuleError("Unknown event.");
    recordCheckpost(actor, field(form, "pass"), event);
  });
}

export async function contest(form: FormData) {
  await run(form, "/dues", (actor) => contestChallan(actor, field(form, "vehicle"), field(form, "ref"), field(form, "reason")));
}

export async function issueMemoAction(form: FormData) {
  await run(form, "/staff", (actor) => {
    const severity = field(form, "severity");
    if (severity !== "minor" && severity !== "major") throw new RuleError("Pick minor or major.");
    memo(actor, field(form, "officer"), severity, field(form, "charge"));
  });
}

export async function disciplineAction(form: FormData) {
  await run(form, "/staff", (actor) => {
    const event = field(form, "event");
    if (event === "enforce") return void enforceSeparation(actor, field(form, "id"));
    disciplineStep(actor, field(form, "id"), event as DisciplineEvent, field(form, "note"), field(form, "penalty") || undefined);
  });
}

export async function suspensionAction(form: FormData) {
  await run(form, "/staff", (actor) => {
    const what = field(form, "what");
    if (what === "suspend") return void suspendOfficer(actor, field(form, "officer"), field(form, "note"), field(form, "case"));
    if (what !== "extend" && what !== "revoke") throw new RuleError("Unknown action.");
    reviewSuspended(actor, field(form, "officer"), what === "extend", field(form, "note"));
  });
}

const CHANGE_KINDS = ["sla", "reports_to", "post", "designation_add", "region_add", "region_rename", "region_archive", "region_restore",
  "office_register", "office_update", "office_archive", "office_restore", "leader_add", "leader_set", "leader_archive", "leader_restore"] as const;

/** Reads a proposed platform change from the form; field checks happen in the domain. */
function changeFrom(form: FormData): Change {
  const kind = CHANGE_KINDS.find((k) => k === field(form, "kind"));
  const f = (name: string) => field(form, name);
  const opt = (name: string) => f(name) || null;
  switch (kind) {
    case "sla": {
      const days: number[] = [];
      for (let i = 0; form.has(`day_${i}`) && i < 10; i++) days.push(Number(f(`day_${i}`)));
      return { kind, service: f("service"), days };
    }
    case "reports_to": return { kind, officer: f("officer"), to: f("to") };
    case "post": return { kind, officer: f("officer"), post: f("post") };
    case "designation_add": return { kind, name: f("name") };
    case "region_add": return { kind, name: f("name"), type: f("type") as RegionKind, parentId: f("parent") };
    case "region_rename": return { kind, id: f("id"), name: f("name") };
    case "region_archive": case "region_restore": return { kind, id: f("id") };
    case "office_register": case "office_update": return { kind, code: f("code").toUpperCase(), name: f("name"), regionId: f("region") };
    case "office_archive": return { kind, code: f("code"), transferTo: opt("transferTo") };
    case "office_restore": return { kind, code: f("code") };
    case "leader_add": return { kind, level: f("level") as LeaderLevel, regionId: opt("region") };
    case "leader_set": return { kind, id: f("id"), name: opt("name"), designation: opt("designation"), email: opt("email"), source: opt("source") };
    case "leader_archive": case "leader_restore": return { kind, id: f("id") };
    default: throw new RuleError("Unknown change.");
  }
}

export async function proposeAction(form: FormData) {
  const tab = field(form, "tab");
  await run(form, `/platform${/^[a-z]{3,12}$/.test(tab) ? `?tab=${tab}` : ""}`, (actor) => {
    const p = propose(actor, changeFrom(form), field(form, "reason"));
    return `/platform?tab=approvals&proposed=${p.id}`;
  });
}

export async function decideAction(form: FormData) {
  await run(form, "/platform?tab=approvals", (actor) => {
    const what = field(form, "decision");
    if (what === "withdraw") return void withdrawProposal(actor, field(form, "id"));
    if (what !== "approve" && what !== "reject") throw new RuleError("Unknown decision.");
    decide(actor, field(form, "id"), what === "approve", field(form, "note"));
  });
}

/* Leaders' attention notes */

export async function attentionAction(form: FormData) {
  const back = new URLSearchParams(field(form, "back"));
  let id = "";
  await run(form, `/insights?${back.toString()}`, (actor) => {
    id = raiseAttention(actor, { office: field(form, "office") || null, region: field(form, "region") || null, category: field(form, "category") || null },
      field(form, "text")).id;
    back.set("sent", id);
    return `/insights?${back.toString()}#notes`;
  });
}

export async function attentionStepAction(form: FormData) {
  await run(form, "/insights#notes", (actor) => {
    const event = field(form, "event");
    if (!["acknowledge", "reply", "close", "escalate"].includes(event)) throw new RuleError("Pick a step.");
    attentionStep(actor, field(form, "id"), event as "acknowledge" | "reply" | "close" | "escalate", field(form, "note"));
  });
}
