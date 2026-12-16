"use client";

import { usePathname } from "next/navigation";
import { switchUser } from "../app/actions.ts";
import { Icon } from "./icon.tsx";

export function RoleSwitcher({ locale, current, users, label, signOut }: {
  locale: string;
  current: string;
  users: { id: string; label: string; active: boolean }[];
  label: string;
  signOut: string;
}) {
  return (
    <form action={switchUser} className="switcher">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="path" value={usePathname()} />
      <Icon name="users" />
      {/* The key resets the control when the signed-in user changes on the server. */}
      <select key={current} name="userId" aria-label={label} defaultValue={current}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        <option value="">{current ? signOut : label}</option>
        {users.map((u) => <option key={u.id} value={u.id} disabled={!u.active}>{u.label}</option>)}
      </select>
      <noscript><button>OK</button></noscript>
    </form>
  );
}
