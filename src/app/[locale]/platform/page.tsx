import Link from "next/link";
import { notFound } from "next/navigation";
import { decideAction, proposeAction } from "../../actions.ts";
import { AssignBoard } from "../../../components/assign-board.tsx";
import { Icon } from "../../../components/icon.tsx";
import { db } from "../../../lib/data/store.ts";
import { isPlatformAdmin, LEVEL_LABEL, REGION_KINDS, REPORTING_LINES_FROZEN, STAFF_ROLES, type ArchiveRecord, type Region } from "../../../lib/domain/platform.ts";
import { SERVICES, serviceName } from "../../../lib/domain/reference.ts";
import { currentUser } from "../../../lib/session-user.ts";

const TABS = [["approvals", "Approvals"], ["people", "People and reporting"], ["limits", "Time limits"], ["places", "Regions and offices"], ["leaders", "Who is responsible"], ["history", "History and archive"]] as const;

/** Platform administration. Every change is proposed by one administrator and approved by the other. */
export default async function Platform({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string; error?: string; proposed?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!isPlatformAdmin(user)) notFound();
  const s = db();
  const tab = TABS.find(([id]) => id === query.tab)?.[0] ?? "approvals";
  const name = (id: string | null) => s.users.find((u) => u.id === id)?.name ?? id ?? "–";
  const day = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const pending = s.proposals.filter((p) => p.status === "pending");
  const staff = s.users.filter((u) => u.active && STAFF_ROLES.includes(u.role));
  const regionName = (id: string | null) => s.regions.find((r) => r.id === id)?.name ?? "India";
  const activeRegions = s.regions.filter((r) => r.status === "active");
  const path = (r: Region): string => (r.parentId ? `${path(s.regions.find((x) => x.id === r.parentId)!)} › ${r.name}` : r.name);
  const placeRegions = activeRegions.filter((r) => r.kind !== "state");
  const busy = (target: string) => pending.some((p) => JSON.stringify(p.change).includes(`"${target}"`));
  const hidden = (kind: string) => (<><input type="hidden" name="locale" value={locale} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="tab" value={tab} /></>);
  const reason = <label>Reason<input name="reason" required minLength={5} maxLength={500} /></label>;
  const archiveNote = (a: ArchiveRecord | null) => a && <small className="muted"> · archived {day(a.at)} by {name(a.proposedBy)} and {name(a.approvedBy)}: {a.reason}</small>;

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Platform administration</h1><p>Every change is proposed by one platform administrator and takes effect only when the other approves it. Nothing is deleted: items are archived with a full record and can be restored.</p></div>
      </div>
      {query.error && <p className="error" role="alert">{query.error}</p>}
      {query.proposed && <p className="tip" role="status"><Icon name="check" /> Change {query.proposed} is waiting for the other administrator.</p>}
      <nav className="tabs" aria-label="Sections">
        {TABS.map(([id, label]) => <Link key={id} href={`/${locale}/platform?tab=${id}`} aria-current={tab === id ? "page" : undefined}>{label}{id === "approvals" && pending.length ? ` (${pending.length})` : ""}</Link>)}
      </nav>

      {tab === "approvals" && (
        <section>
          {pending.length === 0 && <p className="muted">Nothing is waiting for approval.</p>}
          {pending.map((p) => (
            <section className="card" key={p.id}>
              <p><strong>{p.id}</strong> · {p.summary}</p>
              <p className="muted">Proposed by {name(p.proposedBy)} on {day(p.proposedAt)}. Reason: {p.reason}</p>
              <form className="row" action={decideAction}>
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={p.id} />
                {p.proposedBy === user.id ? (
                  <><span className="hint">Waiting for the other administrator.</span><button className="button secondary" name="decision" value="withdraw">Withdraw</button></>
                ) : (
                  <><label>Note (required to reject)<input name="note" maxLength={500} /></label>
                    <button name="decision" value="approve">Approve</button>
                    <button className="button secondary" name="decision" value="reject">Reject</button></>
                )}
              </form>
            </section>
          ))}
        </section>
      )}

      {tab === "people" && (
        <>
          <section className="card">
            <h2 className="step"><Icon name="users" /> Reporting lines</h2>
            {REPORTING_LINES_FROZEN ? (
              <>
                <p className="panel warn">Frozen. Applicant escalations, leaders&apos; attention notes and discipline all follow these lines, so they change only through a release, not here.</p>
                <ul className="list">{staff.map((u) => <li key={u.id}>{u.name} · {u.post ?? u.role} · reports to <strong>{name(u.reportsTo ?? null)}</strong></li>)}</ul>
              </>
            ) : (
              <>
                <p className="muted">Drag a person onto the officer they should report to, or tap one then the other.</p>
                <AssignBoard locale={locale} action={proposeAction} kind="reports_to" field="to" targetLabel="Reports to"
                  people={staff.map((u) => ({ id: u.id, label: u.name, sub: `${u.post ?? u.role} · reports to ${name(u.reportsTo ?? null)}` }))}
                  targets={staff.map((u) => ({ id: u.id, label: u.name, sub: u.post }))}
                  current={Object.fromEntries(staff.map((u) => [u.id, u.reportsTo ?? null]))} />
              </>
            )}
          </section>
          <section className="card">
            <h2 className="step"><Icon name="file" /> Designations</h2>
            <p className="muted">Drag a person onto their designation.</p>
            <AssignBoard locale={locale} action={proposeAction} kind="post" field="post" targetLabel="Designation"
              people={staff.map((u) => ({ id: u.id, label: u.name, sub: u.post }))}
              targets={s.designations.map((d) => ({ id: d, label: d }))}
              current={Object.fromEntries(staff.map((u) => [u.id, u.post ?? null]))} />
            <form className="row" action={proposeAction}>
              {hidden("designation_add")}
              <label>New designation<input name="name" required minLength={3} maxLength={80} /></label>{reason}<button>Propose</button>
            </form>
          </section>
        </>
      )}

      {tab === "limits" && (
        <section className="card">
          <h2 className="step"><Icon name="clock" /> Time limits per stage</h2>
          <p className="muted">Working days each stage may take. The change applies from approval, including stages already running.</p>
          {SERVICES.map((svc) => (
            <form className="row" action={proposeAction} key={svc.slug}>
              {hidden("sla")}<input type="hidden" name="service" value={svc.slug} />
              <strong className="sla-name">{serviceName(svc, "en")}</strong>
              {svc.stages.map((st, i) => <label key={i}>{st.role}<input name={`day_${i}`} type="number" min={1} max={60} required defaultValue={st.slaDays} /></label>)}
              {busy(svc.slug) ? <span className="hint">A change is waiting.</span> : <>{reason}<button>Propose</button></>}
            </form>
          ))}
        </section>
      )}

      {tab === "places" && (
        <>
          <section className="card">
            <h2 className="step"><Icon name="pin" /> Regions</h2>
            <ul className="ready">
              {s.regions.map((r) => (
                <li key={r.id} className={`check-row${r.status === "archived" ? " archived" : ""}`}>
                  <span>{path(r)} <small className="muted">· {r.kind}</small>{archiveNote(r.archived)}</span>
                  {r.kind !== "state" && !busy(r.id) && (
                    <form className="row" action={proposeAction}>
                      {hidden(r.status === "active" ? "region_archive" : "region_restore")}<input type="hidden" name="id" value={r.id} />
                      {reason}<button className="button secondary">{r.status === "active" ? "Archive" : "Restore"}</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
            <form className="row" action={proposeAction}>
              {hidden("region_add")}
              <label>Under<select name="parent" required>{activeRegions.filter((r) => r.kind !== "village").map((r) => <option key={r.id} value={r.id}>{path(r)} ({r.kind})</option>)}</select></label>
              <label>Kind<select name="type">{REGION_KINDS.filter((k) => k !== "state").map((k) => <option key={k}>{k}</option>)}</select></label>
              <label>Name<input name="name" required minLength={2} maxLength={80} /></label>{reason}<button>Propose new region</button>
            </form>
            <form className="row" action={proposeAction}>
              {hidden("region_rename")}
              <label>Rename<select name="id">{placeRegions.map((r) => <option key={r.id} value={r.id}>{path(r)}</option>)}</select></label>
              <label>New name<input name="name" required minLength={2} maxLength={80} /></label>{reason}<button>Propose</button>
            </form>
          </section>

          <section className="card">
            <h2 className="step"><Icon name="office" /> Offices</h2>
            <p className="muted">Archiving an office moves its open files and staff to the office you pick; decided files keep the old code for the record. Codes are never reused.</p>
            <ul className="ready">
              {s.offices.map((o) => {
                const open = s.applications.filter((a) => a.office === o.code && (a.status === "in_progress" || a.status === "with_applicant")).length;
                const people = s.users.filter((u) => u.active && u.office === o.code && STAFF_ROLES.includes(u.role)).length;
                return (
                  <li key={o.code} className={`check-row${o.status === "archived" ? " archived" : ""}`}>
                    <span><span className="mono">{o.code}</span> {o.name} <small className="muted">· {regionName(o.regionId)} · {open} open file(s) · {people} staff</small>{archiveNote(o.archived)}</span>
                    {!busy(o.code) && (o.status === "active" ? (
                      <form className="row" action={proposeAction}>
                        {hidden("office_archive")}<input type="hidden" name="code" value={o.code} />
                        <label>Move to<select name="transferTo" defaultValue=""><option value="">{open || people ? "Choose" : "Nothing to move"}</option>{s.offices.filter((x) => x.status === "active" && x.code !== o.code).map((x) => <option key={x.code} value={x.code}>{x.code} {x.name}</option>)}</select></label>
                        {reason}<button className="button secondary">Archive</button>
                      </form>
                    ) : (
                      <form className="row" action={proposeAction}>{hidden("office_restore")}<input type="hidden" name="code" value={o.code} />{reason}<button className="button secondary">Restore</button></form>
                    ))}
                  </li>
                );
              })}
            </ul>
            <form className="row" action={proposeAction}>
              {hidden("office_register")}
              <label>Code<input name="code" required pattern="[A-Za-z]{2}[0-9]{1,4}" maxLength={6} /></label>
              <label>Name<input name="name" required minLength={3} maxLength={80} /></label>
              <label>Region<select name="region">{placeRegions.map((r) => <option key={r.id} value={r.id}>{path(r)}</option>)}</select></label>
              {reason}<button>Propose new office</button>
            </form>
            <form className="row" action={proposeAction}>
              {hidden("office_update")}
              <label>Office<select name="code">{s.offices.filter((o) => o.status === "active").map((o) => <option key={o.code} value={o.code}>{o.code} {o.name}</option>)}</select></label>
              <label>New name<input name="name" required minLength={3} maxLength={80} /></label>
              <label>Region<select name="region">{placeRegions.map((r) => <option key={r.id} value={r.id}>{path(r)}</option>)}</select></label>
              {reason}<button>Propose</button>
            </form>
          </section>
        </>
      )}

      {tab === "leaders" && (
        <section className="card">
          <h2 className="step"><Icon name="users" /> Who is responsible</h2>
          <p className="muted">Shown on the home page by region. Entries start empty; fill them in only from official pages, with the link.</p>
          {s.leaders.map((l) => (
            <form className={`row${l.status === "archived" ? " archived" : ""}`} action={proposeAction} key={l.id}>
              {hidden(l.status === "active" ? "leader_set" : "leader_restore")}<input type="hidden" name="id" value={l.id} />
              <strong className="sla-name">{l.id} · {LEVEL_LABEL[l.level]} · {regionName(l.regionId)}{l.checkedOn ? ` · checked ${l.checkedOn}` : ""}</strong>
              {l.status === "active" ? (
                busy(l.id) ? <span className="hint">A change is waiting.</span> : (
                  <>
                    <label>Name<input name="name" defaultValue={l.name ?? ""} placeholder="Not set" maxLength={120} /></label>
                    <label>Designation<input name="designation" defaultValue={l.designation ?? ""} placeholder="Not set" maxLength={120} /></label>
                    <label>Official email<input name="email" type="email" defaultValue={l.email ?? ""} placeholder="Not set" maxLength={120} /></label>
                    <label>Source (https)<input name="source" type="url" defaultValue={l.source ?? ""} placeholder="Official page" maxLength={300} /></label>
                    {reason}<button>Propose</button>
                  </>
                )
              ) : <>{archiveNote(l.archived)}{reason}<button className="button secondary">Restore</button></>}
            </form>
          ))}
          <form className="row" action={proposeAction}>
            {hidden("leader_add")}
            <label>Level<select name="level">{Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Region (not for Union)<select name="region" defaultValue=""><option value="">India</option>{activeRegions.map((r) => <option key={r.id} value={r.id}>{path(r)}</option>)}</select></label>
            {reason}<button>Propose new entry</button>
          </form>
          <form className="row" action={proposeAction}>
            {hidden("leader_archive")}
            <label>Archive entry<select name="id">{s.leaders.filter((l) => l.status === "active").map((l) => <option key={l.id} value={l.id}>{l.id} · {LEVEL_LABEL[l.level]} · {regionName(l.regionId)}</option>)}</select></label>
            {reason}<button className="button secondary">Propose archive</button>
          </form>
        </section>
      )}

      {tab === "history" && (
        <section className="card">
          <h2 className="step"><Icon name="file" /> Every decided change</h2>
          {s.proposals.filter((p) => p.status !== "pending").length === 0 && <p className="muted">No decisions yet.</p>}
          <ol className="timeline">
            {s.proposals.filter((p) => p.status !== "pending").toReversed().map((p) => (
              <li key={p.id}><strong>{p.id} {p.status}</strong> · {p.summary} · proposed by {name(p.proposedBy)}, {p.status === "withdrawn" ? "withdrawn" : `decided by ${name(p.decidedBy)}`} {p.decidedAt && day(p.decidedAt)}{p.note ? ` · ${p.note}` : ""} · reason: {p.reason}</li>
            ))}
          </ol>
          <h3>Archive records</h3>
          {[...s.regions, ...s.offices, ...s.leaders].filter((x) => x.archived).map((x) => (
            <details key={"code" in x ? x.code : x.id}>
              <summary>{"code" in x ? `Office ${x.code}` : "kind" in x ? `Region ${x.name}` : `Entry ${x.id}`} · {x.status}{archiveNote(x.archived)}</summary>
              <pre className="snapshot">{JSON.stringify(x.archived!.snapshot, null, 2)}</pre>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
