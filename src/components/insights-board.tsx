"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  backlog, byCategory, byStage, childrenOf, DAY, forecast, incidents, measure, officeOf, officerRows, pathTo, select, weekly,
  STAGE_LABEL, type Child, type Dataset, type Measures, type Node, type Selection,
} from "../lib/domain/insights.ts";

/**
 * The 360° view. Every chart reads the same selection, so a click anywhere filters everything:
 * pick a region or office to drill down, a department or desk to narrow, an officer to see their files.
 * Charts are plain SVG (no styles inline, so the strict content security policy holds) with a table view each.
 */

type Props = { data: Dataset; locale: string; canAsk: boolean; askAction?: (form: FormData) => void; initial?: string };

const PERIODS = [30, 90, 365];
const fmtDate = (t: number) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const pct = (n: number | null) => (n === null ? "–" : `${n}%`);
const sameNode = (a: Node | null, b: Node | null) => !!a && !!b && a.type === b.type && a.id === b.id;

function encode(s: Selection): string {
  const q = new URLSearchParams();
  q.set("node", `${s.node.type}:${s.node.id}`);
  if (s.category) q.set("dept", s.category);
  if (s.stage) q.set("desk", s.stage);
  if (s.days !== 90) q.set("days", String(s.days));
  return q.toString();
}
function decode(d: Dataset, query: string | undefined): Selection {
  const base: Selection = { node: d.root, category: null, stage: null, days: 90 };
  if (!query) return base;
  const q = new URLSearchParams(query);
  const [type, id] = (q.get("node") ?? "").split(":");
  const node = type === "region" && d.regions.some((r) => r.id === id) ? { type, id } as Node
    : type === "office" && d.offices.some((o) => o.code === id) ? { type, id } as Node
    : type === "officer" && d.officers.some((o) => o.id === id) ? { type, id } as Node : d.root;
  const dept = q.get("dept"); const desk = q.get("desk"); const days = Number(q.get("days"));
  return { node, category: d.categories.some((c) => c.id === dept) ? dept : null, stage: desk && STAGE_LABEL[desk] ? desk : null,
    days: PERIODS.includes(days) ? days : 90 };
}

/** Width of an element, so charts draw at real size and stay crisp on phones. */
function useWidth(fallback = 640) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The chart sits inside a panel with 1rem padding and a border on each side.
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.floor(e!.contentRect.width) - 34)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const keyActivate = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } };

function Panel({ title, sub, children, table, id }: { title: string; sub?: string; children: ReactNode; table?: ReactNode; id?: string }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="viz-panel" aria-labelledby={id}>
      <header>
        <div><h2 id={id}>{title}</h2>{sub && <p className="muted">{sub}</p>}</div>
        {table && <button type="button" className="link-button" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>{asTable ? "Chart" : "Table"}</button>}
      </header>
      {asTable && table ? <div className="table-wrap">{table}</div> : children}
    </section>
  );
}

/** SVG tooltip: a card drawn inside the chart, kept within its edges. */
function Tip({ x, y, w, lines }: { x: number; y: number; w: number; lines: string[] }) {
  const width = Math.max(...lines.map((l) => l.length)) * 6.6 + 20;
  const height = lines.length * 17 + 12;
  const left = Math.min(Math.max(4, x - width / 2), w - width - 4);
  const top = Math.max(4, y - height - 10);
  return (
    <g className="viz-tip" transform={`translate(${left},${top})`} pointerEvents="none">
      <rect width={width} height={height} rx="6" />
      {lines.map((l, i) => <text key={i} x="10" y={20 + i * 17} className={i === 0 ? "strong" : undefined}>{l}</text>)}
    </g>
  );
}

/** Stacked horizontal bars: open files on track and late. Rows are clickable when `onPick` is given. */
function OpenBars({ rows, onPick, active, width }: {
  rows: { key: string; label: string; sub?: string; m: Measures; node?: Node | null }[];
  onPick?: (row: { key: string; node?: Node | null }) => void; active?: string | null; width: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const labelW = Math.min(220, Math.max(120, width * 0.34));
  const valueW = 92;
  const plotW = Math.max(60, width - labelW - valueW);
  const max = Math.max(1, ...rows.map((r) => r.m.open));
  const rowH = 40;
  const h = rows.length * rowH + 8;
  return (
    <svg className="viz" width={width} height={h} role="list" aria-label="Open files, on track and late">
      {rows.map((r, i) => {
        const y = 4 + i * rowH;
        const onTrack = r.m.open - r.m.late;
        const wOn = (onTrack / max) * plotW;
        const wLate = (r.m.late / max) * plotW;
        const picked = active === r.key;
        const clickable = !!onPick && r.node !== undefined && r.node !== null;
        return (
          <g key={r.key} role="listitem" tabIndex={clickable ? 0 : -1} className={`viz-row${clickable ? " clickable" : ""}${picked ? " picked" : ""}`}
            aria-label={`${r.label}: ${r.m.open} open, ${r.m.late} late${clickable ? ". Press to drill down." : ""}`}
            onClick={() => clickable && onPick!(r)} onKeyDown={clickable ? keyActivate(() => onPick!(r)) : undefined}
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
            <rect className="hit" x="0" y={y} width={width} height={rowH - 4} rx="6" />
            <text x="8" y={y + 15} className="label">{r.label.length > 30 ? `${r.label.slice(0, 29)}…` : r.label}</text>
            {r.sub && <text x="8" y={y + 30} className="sub">{r.sub}</text>}
            {wOn > 0 && <rect className="bar on" x={labelW} y={y + 9} width={Math.max(2, wOn - (wLate > 0 ? 1 : 0))} height="18" rx="4" />}
            {wLate > 0 && <rect className="bar late" x={labelW + wOn + (wOn > 0 ? 1 : 0)} y={y + 9} width={Math.max(2, wLate - (wOn > 0 ? 1 : 0))} height="18" rx="4" />}
            <text x={labelW + wOn + wLate + 6} y={y + 23} className="value">{r.m.open}{r.m.late ? ` · ${r.m.late} late` : ""}</text>
          </g>
        );
      })}
      {hover !== null && rows[hover] && (() => {
        const r = rows[hover]!;
        return <Tip x={labelW + plotW / 2} y={4 + hover * rowH + 4} w={width} lines={[
          r.label, `Open ${r.m.open} · late ${r.m.late}${r.m.waiting ? ` · with applicant ${r.m.waiting}` : ""}`,
          ...(r.m.decided ? [`Decided ${r.m.decided} · on time ${pct(r.m.onTimePct)} · avg ${r.m.avgDays ?? "–"} days`] : []),
          `Escalated ${r.m.escalated} · under leader attention ${r.m.attention}`,
          ...(r.node ? ["Select to drill down"] : []),
        ]} />;
      })()}
    </svg>
  );
}

/** Weekly received and decided: two lines on one count axis, crosshair tooltip. */
function FlowChart({ weeks, width }: { weeks: ReturnType<typeof weekly>; width: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const h = 220, left = 36, right = 74, top = 14, bottom = 28;
  const plotW = width - left - right, plotH = h - top - bottom;
  const max = Math.max(4, ...weeks.flatMap((w) => [w.received, w.decided]));
  const x = (i: number) => left + (weeks.length === 1 ? plotW / 2 : (i / (weeks.length - 1)) * plotW);
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const line = (key: "received" | "decided") => weeks.map((w, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(w[key]).toFixed(1)}`).join("");
  const ticks = [0, Math.round(max / 2), max];
  const last = weeks.at(-1);
  const labelStep = Math.ceil(weeks.length / Math.max(2, Math.floor(plotW / 70)));
  return (
    <svg className="viz" width={width} height={h} role="img" aria-label="Files received and decided each week">
      {ticks.map((t) => <g key={t}><line className="grid" x1={left} x2={left + plotW} y1={y(t)} y2={y(t)} /><text className="axis" x={left - 6} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
      {weeks.map((w, i) => i % labelStep === 0 && <text key={i} className="axis" x={x(i)} y={h - 8} textAnchor="middle">{fmtDate(w.to - DAY)}</text>)}
      {hover !== null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={top} y2={top + plotH} />}
      <path className="line s1" d={line("received")} />
      <path className="line s2" d={line("decided")} />
      {weeks.map((w, i) => <g key={i}>
        <circle className="dot s1" cx={x(i)} cy={y(w.received)} r={hover === i ? 5 : 3} />
        <circle className="dot s2" cx={x(i)} cy={y(w.decided)} r={hover === i ? 5 : 3} />
      </g>)}
      {last && <>
        <text className="end-label" x={x(weeks.length - 1) + 8} y={y(last.received) + (last.received >= last.decided ? -2 : 12)}>Received</text>
        <text className="end-label" x={x(weeks.length - 1) + 8} y={y(last.decided) + (last.received >= last.decided ? 12 : -2)}>Decided</text>
      </>}
      {weeks.map((_, i) => (
        <rect key={i} className="hit-col" x={x(i) - plotW / Math.max(1, weeks.length - 1) / 2} y={top} width={plotW / Math.max(1, weeks.length - 1)} height={plotH}
          onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
      ))}
      {hover !== null && <Tip x={x(hover)} y={top + 30} w={width} lines={[`Week to ${fmtDate(weeks[hover]!.to - DAY)}`, `Received ${weeks[hover]!.received}`, `Decided ${weeks[hover]!.decided}`]} />}
    </svg>
  );
}

/** Backlog at each week end, then a straight-line forecast with its band. */
function BacklogChart({ history, fc, width }: { history: ReturnType<typeof backlog>; fc: ReturnType<typeof forecast>; width: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const h = 220, left = 36, right = 74, top = 14, bottom = 28;
  const pts = [...history.map((p) => ({ at: p.at, open: p.open, low: null as number | null, high: null as number | null, ahead: false })),
    ...fc.points.map((p) => ({ ...p, ahead: true }))];
  const plotW = width - left - right, plotH = h - top - bottom;
  const max = Math.max(4, ...pts.map((p) => p.high ?? p.open));
  const x = (i: number) => left + (i / (pts.length - 1)) * plotW;
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const n = history.length;
  const hist = history.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.open).toFixed(1)}`).join("");
  const area = `${hist}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
  const ahead = [{ i: n - 1, v: history[n - 1]!.open }, ...fc.points.map((p, k) => ({ i: n + k, v: p.open }))]
    .map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const band = [
    `M${x(n - 1).toFixed(1)},${y(history[n - 1]!.open).toFixed(1)}`,
    ...fc.points.map((p, k) => `L${x(n + k).toFixed(1)},${y(p.high).toFixed(1)}`),
    ...[...fc.points].reverse().map((p, k) => `L${x(n + fc.points.length - 1 - k).toFixed(1)},${y(p.low).toFixed(1)}`), "Z",
  ].join("");
  const ticks = [0, Math.round(max / 2), max];
  const labelStep = Math.ceil(pts.length / Math.max(2, Math.floor(plotW / 70)));
  const p = hover !== null ? pts[hover]! : null;
  return (
    <svg className="viz" width={width} height={h} role="img" aria-label={`Open files each week and a ${fc.points.length}-week forecast`}>
      {ticks.map((t) => <g key={t}><line className="grid" x1={left} x2={left + plotW} y1={y(t)} y2={y(t)} /><text className="axis" x={left - 6} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
      {pts.map((q, i) => i % labelStep === 0 && <text key={i} className="axis" x={x(i)} y={h - 8} textAnchor="middle">{fmtDate(q.at)}</text>)}
      <rect className="ahead-zone" x={x(n - 1)} y={top} width={x(pts.length - 1) - x(n - 1)} height={plotH} />
      <text className="axis" x={x(n - 1) + 4} y={top + 10}>Forecast</text>
      <path className="area s1" d={area} />
      <path className="band" d={band} />
      <path className="line s1" d={hist} />
      <path className="line s1 dashed" d={ahead} />
      {hover !== null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={top} y2={top + plotH} />}
      {pts.map((q, i) => <circle key={i} className={`dot s1${q.ahead ? " hollow" : ""}`} cx={x(i)} cy={y(q.open)} r={hover === i ? 5 : 3} />)}
      <text className="end-label" x={x(pts.length - 1) + 8} y={y(pts.at(-1)!.open) + 4}>{pts.at(-1)!.open} open</text>
      {pts.map((_, i) => (
        <rect key={i} className="hit-col" x={x(i) - plotW / (pts.length - 1) / 2} y={top} width={plotW / (pts.length - 1)} height={plotH}
          onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
      ))}
      {p && <Tip x={x(hover!)} y={top + 30} w={width} lines={p.ahead
        ? [`Forecast, ${fmtDate(p.at)}`, `About ${p.open} open`, `Likely ${p.low} to ${p.high}`]
        : [`${fmtDate(p.at)}`, `${p.open} open`]} />}
    </svg>
  );
}

export function InsightsBoard({ data, locale, canAsk, askAction, initial }: Props) {
  const [sel, setSel] = useState<Selection>(() => decode(data, initial));
  const [ref, width] = useWidth();
  const [ref2, width2] = useWidth(320);
  useEffect(() => { window.history.replaceState(null, "", `?${encode(sel)}`); }, [sel]);

  const facts = useMemo(() => select(data, sel), [data, sel]);
  const m = useMemo(() => measure(facts, sel.days, data.now), [facts, sel.days, data.now]);
  const kids = useMemo(() => (sel.node.type === "officer" ? [] : childrenOf(data, sel)), [data, sel]);
  const cats = useMemo(() => byCategory(data, select(data, sel, ["category"]), sel.days), [data, sel]);
  const desks = useMemo(() => byStage(select(data, sel, ["stage"])), [data, sel]);
  const weeksN = Math.max(4, Math.min(16, Math.round(sel.days / 7)));
  const flow = useMemo(() => weekly(facts, weeksN, data.now), [facts, weeksN, data.now]);
  const history = useMemo(() => backlog(facts, weeksN, data.now), [facts, weeksN, data.now]);
  const fc = useMemo(() => forecast(facts, data.now), [facts, data.now]);
  const officers = useMemo(() => officerRows(data, sel), [data, sel]);
  const inc = useMemo(() => incidents(data, sel, facts), [data, sel, facts]);
  const path = pathTo(data, sel.node);
  const late = facts.filter((f) => f.status === "open" && f.late).sort((a, b) => b.lateDays - a.lateDays);
  const service = (slug: string) => data.services.find((x) => x.slug === slug)?.name ?? slug;
  const officerName = (id: string | null) => data.officers.find((o) => o.id === id)?.name ?? "Not taken yet";

  const go = (node: Node) => setSel((s) => ({ ...s, node }));
  const office = officeOf(data, sel.node);
  const head = office ? data.officers.find((o) => o.role === "rto" && o.office === office && !o.suspended) : undefined;
  const addressee = head ?? data.officers.find((o) => o.role === "state_admin" && !o.suspended);
  const nodeLabel = path.at(-1)?.label ?? "";
  const trend = fc.points.at(-1)!.open - fc.start;

  return (
    <div className="insights">
      <div className="viz-filters" role="group" aria-label="Filters">
        <nav aria-label="Drill-down path" className="crumbs">
          {path.map((p, i) => (
            <span key={`${p.type}:${p.id}`}>
              {i > 0 && <span aria-hidden="true"> › </span>}
              {i < path.length - 1 ? <button type="button" className="link-button" onClick={() => go(p)}>{p.label}</button> : <strong>{p.label}</strong>}
            </span>
          ))}
        </nav>
        <div className="chips">
          {PERIODS.map((d) => <button key={d} type="button" className="chip" aria-pressed={sel.days === d} onClick={() => setSel((s) => ({ ...s, days: d }))}>{d === 365 ? "1 year" : `${d} days`}</button>)}
          {sel.category && <button type="button" className="chip" aria-pressed="true" onClick={() => setSel((s) => ({ ...s, category: null }))}>{data.categories.find((c) => c.id === sel.category)?.label} ✕</button>}
          {sel.stage && <button type="button" className="chip" aria-pressed="true" onClick={() => setSel((s) => ({ ...s, stage: null }))}>{STAGE_LABEL[sel.stage]} ✕</button>}
          {(sel.category || sel.stage || !sameNode(sel.node, data.root)) && <button type="button" className="link-button" onClick={() => setSel((s) => ({ ...s, node: data.root, category: null, stage: null }))}>Reset</button>}
        </div>
      </div>

      <div className="kpis">
        <div className="kpi"><span>Open files</span><strong>{m.open}</strong><small>{m.waiting} with applicants</small></div>
        <div className={`kpi${m.late ? " alert" : ""}`}><span>Past the time limit</span><strong>{m.late}</strong><small>{m.open ? Math.round((m.late / m.open) * 100) : 0}% of open</small></div>
        <div className="kpi"><span>Decided, {sel.days === 365 ? "1 year" : `${sel.days} days`}</span><strong>{m.decided}</strong><small>{m.received} received</small></div>
        <div className="kpi"><span>On time</span><strong>{pct(m.onTimePct)}</strong><small>avg {m.avgDays ?? "–"} days</small></div>
        <div className="kpi"><span>Complaints open</span><strong>{inc.complaints.open}</strong><small>{inc.complaints.confirmed} confirmed</small></div>
        <div className="kpi"><span>Escalations open</span><strong>{m.escalated}</strong><small>{inc.outages} outage{inc.outages === 1 ? "" : "s"} recorded</small></div>
        <div className={`kpi${trend > 0 ? " alert" : ""}`}><span>In 4 weeks</span><strong>~{fc.points.at(-1)!.open}</strong>
          <small>{trend > 0 ? `▲ growing by ${trend}` : trend < 0 ? `▼ falling by ${-trend}` : "steady"}{fc.weeksToClear ? ` · clears in ~${fc.weeksToClear} wk` : ""}</small></div>
      </div>

      <div className="viz-grid">
        <div ref={ref} className="viz-wide">
          {sel.node.type !== "officer" ? (
            <Panel id="by-place" title={sel.node.type === "office" ? `Desks and officers · ${nodeLabel}` : `By place · ${nodeLabel}`}
              sub={sel.node.type === "office" ? "Open files each officer holds. Select one to see their files." : "Open files, on track and late. Select a place to drill down."}
              table={<ChildTable rows={kids} />}>
              <Legend />
              <OpenBars width={width} rows={kids.map((c, i) => ({ key: c.node ? `${c.node.type}:${c.node.id}` : `q${i}`, label: c.label, sub: c.sub, m: c.m, node: c.node }))}
                onPick={(r) => r.node && go(r.node)} />
            </Panel>
          ) : (
            <Panel id="files" title={`Files held · ${nodeLabel}`} sub="Late files first. Numbers only: applicants' details are not shown here.">
              <FileTable rows={facts.filter((f) => f.status === "open").sort((a, b) => b.lateDays - a.lateDays)} service={service} officerName={officerName} />
            </Panel>
          )}
        </div>
        <div ref={ref2}>
          <Panel id="by-dept" title="By department" sub="Select one to filter every chart." table={<ChildTable rows={cats.map((c) => ({ node: null, label: c.label, sub: "", m: c.m }))} />}>
            <OpenBars width={width2} rows={cats.map((c) => ({ key: c.id, label: c.label, m: c.m, node: { type: "region", id: c.id } }))}
              active={sel.category} onPick={(r) => setSel((s) => ({ ...s, category: s.category === r.key ? null : r.key }))} />
          </Panel>
        </div>
        <div>
          <Panel id="by-desk" title="Where files wait" sub="Open files by desk. Select one to filter." table={
            <table><thead><tr><th>Desk</th><th>Open</th><th>Late</th></tr></thead><tbody>{desks.map((d) => <tr key={d.id}><td>{d.label}</td><td>{d.open}</td><td>{d.late}</td></tr>)}</tbody></table>}>
            <OpenBars width={width2} rows={desks.map((d) => ({ key: d.id, label: d.label, m: { ...m, open: d.open, late: d.late, waiting: 0, decided: 0, onTimePct: null, avgDays: null, escalated: 0, attention: 0 }, node: { type: "region", id: d.id } }))}
              active={sel.stage} onPick={(r) => setSel((s) => ({ ...s, stage: s.stage === r.key ? null : r.key }))} />
          </Panel>
        </div>
        <div className="viz-wide">
          <Panel id="flow" title="Received and decided each week" sub="When decisions fall below intake, the backlog grows." table={
            <table><thead><tr><th>Week to</th><th>Received</th><th>Decided</th></tr></thead><tbody>{flow.map((w) => <tr key={w.to}><td>{fmtDate(w.to - DAY)}</td><td>{w.received}</td><td>{w.decided}</td></tr>)}</tbody></table>}>
            <p className="viz-legend"><span className="key s1" /> Received <span className="key s2" /> Decided</p>
            <FlowChart weeks={flow} width={width} />
          </Panel>
        </div>
        <div className="viz-wide">
          <Panel id="backlog" title="Backlog and forecast" sub={`Straight line from the last 8 weeks: about ${fc.intake} received and ${fc.clearance} decided a week. The shaded band is the likely range. A guide, not a promise.`} table={
            <table><thead><tr><th>Week</th><th>Open</th><th>Likely range</th></tr></thead><tbody>
              {history.map((p) => <tr key={p.at}><td>{fmtDate(p.at)}</td><td>{p.open}</td><td>actual</td></tr>)}
              {fc.points.map((p) => <tr key={p.at}><td>{fmtDate(p.at)}</td><td>~{p.open}</td><td>{p.low}–{p.high}</td></tr>)}</tbody></table>}>
            <BacklogChart history={history} fc={fc} width={width} />
          </Panel>
        </div>
        <div className="viz-wide">
          <Panel id="officers" title="Bottlenecks by officer" sub="Who holds the most late files. Late % is for stages they finished in the period. Select a row to see that officer's files.">
            <div className="table-wrap">
              <table className="clickable-rows">
                <thead><tr><th>Officer</th><th>Office</th><th>Desk</th><th>Holds</th><th>Late</th><th>Oldest</th><th>Late % (done)</th><th>Signal</th></tr></thead>
                <tbody>{officers.slice(0, 15).map((o) => (
                  <tr key={o.id} tabIndex={0} aria-selected={sel.node.type === "officer" && sel.node.id === o.id}
                    onClick={() => go({ type: "officer", id: o.id })} onKeyDown={keyActivate(() => go({ type: "officer", id: o.id }))}>
                    <td>{o.name}</td><td className="mono">{o.office}</td><td>{o.desk}</td><td>{o.held}</td><td>{o.lateHeld}</td>
                    <td>{o.oldestDays ? `${o.oldestDays} d` : "–"}</td><td>{pct(o.latePct)} <small className="muted">of {o.handled}</small></td>
                    <td>{o.suspended ? <span className="pill-tag with_applicant">Suspended</span> : o.bottleneck ? <span className="pill-tag breached">⚠ Bottleneck</span> : <span className="pill-tag onTrack">OK</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {officers.length === 0 && <p className="muted">No officers in this selection.</p>}
          </Panel>
        </div>
        <div>
          <Panel id="tickets" title="Tickets and incidents" sub="Complaints, applicant escalations and outages in this selection.">
            <ul className="inc">
              <li><strong>{inc.complaints.open}</strong> complaints open · {inc.complaints.confirmed} confirmed · {inc.complaints.dismissed} dismissed</li>
              {inc.escalations.map((e) => <li key={e.label}><strong>{e.count}</strong> escalations at {e.label}</li>)}
              <li><strong>{inc.outages}</strong> open files affected by a recorded outage</li>
              <li><strong>{m.attention}</strong> open files under a leader&apos;s attention note</li>
            </ul>
          </Panel>
        </div>
        <div>
          <Panel id="late" title="Oldest late files" sub="File numbers only.">
            <FileTable rows={late.slice(0, 8)} service={service} officerName={officerName} compact />
            {late.length > 8 && <p className="muted">and {late.length - 8} more</p>}
          </Panel>
        </div>
      </div>

      {canAsk && askAction && addressee && (
        <section className="viz-panel ask" aria-labelledby="ask">
          <h2 id="ask">Ask for attention</h2>
          <p className="muted">Goes to <strong>{addressee.name}</strong> ({addressee.post}) about <strong>{nodeLabel}</strong>
            {sel.category ? `, ${data.categories.find((c) => c.id === sel.category)?.label}` : ""}, listing {late.length} late file{late.length === 1 ? "" : "s"}.
            They acknowledge within 15 days and send an action taken report within 15 days after that. Ask for timely disposal, never for a particular decision.
            Notes are recorded and visible to the vigilance cell.</p>
          <form action={askAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="office" value={office ?? ""} />
            <input type="hidden" name="region" value={sel.node.type === "region" ? sel.node.id : ""} />
            <input type="hidden" name="category" value={sel.category ?? ""} />
            <input type="hidden" name="back" value={encode(sel)} />
            <label>What you are asking for<textarea name="text" required minLength={10} maxLength={800} rows={3}
              placeholder="For example: please clear the late files in order of age and report how the rest will be cleared." /></label>
            <button disabled={late.length === 0}>Send note</button>
            {late.length === 0 && <span className="hint"> Nothing is late here.</span>}
          </form>
        </section>
      )}
    </div>
  );
}

function Legend() {
  return <p className="viz-legend"><span className="key on" /> On track <span className="key late" /> Late (past the time limit)</p>;
}

function ChildTable({ rows }: { rows: Child[] }) {
  return (
    <table><thead><tr><th>Name</th><th>Open</th><th>Late</th><th>Decided</th><th>On time</th><th>Avg days</th><th>Escalated</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.label}><td>{r.label}</td><td>{r.m.open}</td><td>{r.m.late}</td><td>{r.m.decided}</td><td>{pct(r.m.onTimePct)}</td><td>{r.m.avgDays ?? "–"}</td><td>{r.m.escalated}</td></tr>)}</tbody></table>
  );
}

function FileTable({ rows, service, officerName, compact }: { rows: Dataset["facts"]; service: (s: string) => string; officerName: (id: string | null) => string; compact?: boolean }) {
  if (!rows.length) return <p className="muted">No open files here.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>File</th>{!compact && <th>Service</th>}<th>Desk</th><th>Status</th>{!compact && <th>With</th>}</tr></thead>
        <tbody>{rows.map((f) => (
          <tr key={f.no}>
            <td className="mono">{f.no}<br /><small className="muted">{f.office}</small></td>
            {!compact && <td>{service(f.service)}</td>}
            <td>{f.stage ? STAGE_LABEL[f.stage] : "–"}</td>
            <td>{f.late ? <span className="pill-tag breached">{f.lateDays} d late</span> : <span className="pill-tag onTrack">On track</span>}
              {f.esc !== null && <small className="muted"> · escalated</small>}{f.attention && <small className="muted"> · attention</small>}</td>
            {!compact && <td>{officerName(f.assignee)}</td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
