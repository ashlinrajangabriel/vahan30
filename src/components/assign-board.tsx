"use client";

import { useState } from "react";

interface Item { id: string; label: string; sub?: string }

/**
 * Drag a person onto a target (a manager or a designation) to fill in a proposal.
 * Tap a person, then tap a target, on touch screens. The selects below work without JavaScript.
 */
export function AssignBoard({ people, targets, current, field, targetLabel, kind, locale, action }: {
  people: Item[];
  targets: Item[];
  /** Each person's current target. */
  current: Record<string, string | null>;
  field: string;
  targetLabel: string;
  kind: string;
  locale: string;
  action: (form: FormData) => Promise<void>;
}) {
  const [person, setPerson] = useState("");
  const [target, setTarget] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const name = (id: string) => people.find((p) => p.id === id)?.label ?? id;

  return (
    <div className="board">
      <div>
        <span className="field-label">People</span>
        <ul className="board-list">
          {people.map((p) => (
            <li key={p.id}>
              <button type="button" draggable className={`board-item${person === p.id ? " picked" : ""}`}
                onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); setPerson(p.id); }}
                onClick={() => setPerson(p.id)} aria-pressed={person === p.id}>
                <strong>{p.label}</strong>{p.sub && <small>{p.sub}</small>}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <span className="field-label">{targetLabel}: drop here</span>
        <ul className="board-list">
          {targets.map((t) => (
            <li key={t.id}>
              <div role="button" tabIndex={0} className={`board-target${over === t.id ? " over" : ""}${target === t.id ? " picked" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(t.id); }} onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setPerson(e.dataTransfer.getData("text/plain")); setTarget(t.id); setOver(null); }}
                onClick={() => setTarget(t.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setTarget(t.id); } }}>
                <strong>{t.label}</strong>{t.sub && <small>{t.sub}</small>}
                <small className="muted">{Object.entries(current).filter(([, v]) => v === t.id).map(([id]) => name(id)).join(", ") || "Nobody"}</small>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <form className="row board-form" action={action}>
        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="tab" value="people" />
        <label>Person<select name="officer" required value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">Choose</option>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select></label>
        <label>{targetLabel}<select name={field} required value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Choose</option>{targets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select></label>
        <label>Reason<input name="reason" required minLength={5} maxLength={500} /></label>
        <button>Propose</button>
      </form>
    </div>
  );
}
