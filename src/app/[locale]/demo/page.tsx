import { notFound } from "next/navigation";
import { switchUser } from "../../actions.ts";
import { db } from "../../../lib/data/store.ts";
import { demoMode } from "../../../lib/security/session.ts";
import { currentUser } from "../../../lib/session-user.ts";

export default async function Demo({ params }: { params: Promise<{ locale: string }> }) {
  if (!demoMode()) notFound();
  const { locale } = await params;
  const user = await currentUser();
  return (
    <>
      <h1>Demo users</h1>
      <p>Switch role to see that person&apos;s experience. All data is made up and resets on restart.</p>
      <form action={switchUser}>
        <input type="hidden" name="locale" value={locale} />
        <ul className="grid">
          {db().users.map((u) => (
            <li key={u.id}>
              <button className="card" name="userId" value={u.id} disabled={!u.active} aria-pressed={u.id === user?.id}>
                <strong>{u.name}</strong>
                <span>{u.role.replace("_", " ")}{u.office ? ` · ${u.office}` : ""}{u.active ? "" : " · offboarded"}</span>
              </button>
            </li>
          ))}
        </ul>
        {user && <button name="userId" value="">Sign out</button>}
      </form>
    </>
  );
}
