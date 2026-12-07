import { PageHeader, Empty, TextLink } from "@/components/ui";
import { Composer } from "@/components/Composer";
import { composerData } from "@/lib/composer-data";
import { config } from "@/lib/env";

export const metadata = { title: "New post" };

export default async function NewPostPage({ searchParams }: { searchParams: Promise<{ account?: string; date?: string }> }) {
  const sp = await searchParams;
  const d = await composerData();
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? `${sp.date}T14:00` : "";
  return (
    <>
      <PageHeader title="New post" description="Write it, pick a time, send it to the client. It publishes only after they approve." />
      {d.composerAccounts.length === 0 ? (
        <Empty title="No accounts yet" action={<TextLink href="/clients">Add a client and an account</TextLink>}>
          Posts belong to a client&apos;s X account.
        </Empty>
      ) : (
        <Composer
          accounts={d.composerAccounts}
          bannedByClient={d.bannedByClient}
          otherPosts={d.otherPosts}
          aiConfigured={config.aiConfigured}
          initial={{ accountId: sp.account, segments: [""], scheduledAt: date }}
        />
      )}
    </>
  );
}
