import Link from "next/link";
import { Nav } from "@/components/Nav";
import { getStore } from "@/lib/data/store";
import { config, env } from "@/lib/env";
import { logoutAction } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const store = await getStore();
  const [tasks, mentions] = await Promise.all([store.listTasks({ status: "open" }), store.listMentions({ limit: 500 })]);
  const unread = mentions.filter((m) => !m.isRead).length;

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[236px_1fr]">
      <aside className="no-print border-b border-line-soft bg-night px-3 py-3 lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0 lg:px-4 lg:py-6">
        <div className="mb-3 flex items-center justify-between gap-3 px-2 lg:mb-8 lg:block">
          <Link href="/" className="block">
            <span className="font-display text-[1.45rem] font-bold tracking-[-0.03em]" style={{ fontVariationSettings: '"wdth" 75' }}>
              Social OS
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-1.5 lg:mt-2">
            {config.demo && (
              <span
                className="rounded-full border border-changes/50 bg-changes/10 px-2 py-0.5 text-xs font-medium text-changes"
                title="No database configured. Using in-memory demo data with fictional clients."
              >
                Demo
              </span>
            )}
            <span className={`rounded-full border px-2 py-0.5 text-xs ${env.postingEnabled ? "border-ok/50 text-ok" : "border-line text-faint"}`}>
              Posting {env.postingEnabled ? "on" : "off"}
            </span>
          </div>
        </div>
        <Nav openTasks={tasks.length} unread={unread} />
        {config.authRequired && (
          <form action={logoutAction} className="mt-6 hidden px-2 lg:block">
            <button className="text-sm text-faint hover:text-ink">Sign out</button>
          </form>
        )}
      </aside>
      <main className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</main>
    </div>
  );
}
