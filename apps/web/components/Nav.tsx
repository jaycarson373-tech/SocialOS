"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: { href: string; label: string; icon: string }[] = [
  { href: "/", label: "Today", icon: "M4 12h4l3-7 4 14 3-7h2" },
  { href: "/calendar", label: "Calendar", icon: "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" },
  { href: "/clients", label: "Clients", icon: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M22 20c0-2.5-2-4.3-4.5-4.9" },
  { href: "/inbox", label: "Mentions", icon: "M4 5h16v11H8l-4 4zM8 9h8M8 12h5" },
  { href: "/queue", label: "Manual queue", icon: "M5 6h14M5 12h14M5 18h9M3 6h.01M3 12h.01M3 18h.01" },
  { href: "/analytics", label: "Analytics", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { href: "/compliance", label: "Compliance", icon: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5" },
  { href: "/settings", label: "Settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.4-1.4L17 5l-3-1-1 2h-2l-1-2-3 1 .3 2L5.9 8.3 4 8l-1 3 2 1v0l-2 1 1 3 2-.3 1.4 1.4L7 19l3 1 1-2h2l1 2 3-1-.3-2 1.4-1.4 2 .3 1-3z" },
];

export function Nav({ openTasks, unread }: { openTasks: number; unread: number }) {
  const path = usePathname();
  const badge = (href: string) => (href === "/queue" ? openTasks : href === "/inbox" ? unread : 0);
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {ITEMS.map((it) => {
        const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
        const n = badge(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`group flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
              active ? "bg-raised text-ink" : "text-muted hover:bg-raised/60 hover:text-ink"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={it.icon} />
            </svg>
            <span>{it.label}</span>
            {n > 0 && <span className="tnum ml-auto rounded-full bg-line px-1.5 text-xs text-ink">{n}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
