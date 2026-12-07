import { readFile } from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Compliance" };

export default async function CompliancePage() {
  // Trusted, repo-controlled markdown (docs/x-rules.md copied at build time).
  const md = await readFile(path.join(process.cwd(), "content", "x-rules.md"), "utf8").catch(
    () => "# X platform rules\n\nThe rules document is missing. Run `npm run sync-docs`.",
  );
  const body = md.replace(/^# .*\n/, "");
  const html = await marked.parse(body, { gfm: true });
  return (
    <>
      <PageHeader
        title="Compliance"
        description="What X allows, and how Social OS stays inside it. Rendered from docs/x-rules.md in the repo."
      />
      <article className="prose-sos max-w-3xl" dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}
