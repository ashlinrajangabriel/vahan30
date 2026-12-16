import type { Check } from "../lib/domain/requirements.ts";
import type { translator } from "../lib/i18n/index.ts";

export function CheckList({ checks, t, askReferences = false }: {
  checks: Check[];
  t: ReturnType<typeof translator>;
  askReferences?: boolean;
}) {
  return (
    <ul className="checks">
      {checks.map((c) => (
        <li key={c.key}>
          <span className={`tag ${c.status}`}>{t(`ck_${c.status}`)}</span>
          <div>
            {c.label}
            <small>{c.detail}</small>
            {askReferences && c.status === "upload" && (
              <input name={`ref_${c.key}`} required maxLength={60} placeholder={t("refHint")} aria-label={c.label} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
