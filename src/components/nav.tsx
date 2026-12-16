"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icon.tsx";

export function Nav({ items, label, jurisdiction }: {
  items: { href: string; label: string; icon: string }[];
  label: string;
  jurisdiction: string;
}) {
  const path = usePathname();
  const category = useSearchParams().get("category");
  const [openAt, setOpenAt] = useState<string | null>(null);
  // The drawer closes by itself once the page changes.
  const open = openAt === path;
  const active = (href: string) => {
    const [base, query] = href.split("?");
    if (query) return path === base && `category=${category}` === query;
    return base!.split("/").length === 2 ? path === base : path.startsWith(base!);
  };

  return (
    <nav aria-label={label} className="nav">
      <div className="wrap">
        <button className="menu-button" aria-expanded={open} aria-controls="nav-list" onClick={() => setOpenAt(open ? null : path)}>
          <Icon name="menu" /> {label}
        </button>
        <ul id="nav-list" className={open ? "open" : undefined}>
          {items.map((i) => (
            <li key={i.href}>
              <Link href={i.href} aria-current={active(i.href) ? "page" : undefined} onClick={() => setOpenAt(null)}>
                <Icon name={i.icon} /> {i.label}
              </Link>
            </li>
          ))}
        </ul>
        <span className="jurisdiction mono">{jurisdiction}</span>
      </div>
    </nav>
  );
}
