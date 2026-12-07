import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { config } from "@/lib/env";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  if (!config.authRequired) redirect("/");
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <p className="font-display text-[2rem] font-bold tracking-[-0.03em]" style={{ fontVariationSettings: '"wdth" 75' }}>
          Social OS
        </p>
        <p className="mt-1 mb-8 text-sm text-muted">Operator sign-in.</p>
        <LoginForm next={sp.next ?? "/"} emailMode={config.supabaseAuth} />
      </div>
    </main>
  );
}
