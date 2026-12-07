// Copies ../../docs/x-rules.md into ./content so the web app stays self-contained
// (Vercel Root Directory = apps/web). The copy is committed too, so builds work
// even when the parent folder is not available.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "../../../docs/x-rules.md");
const dest = resolve(here, "../content/x-rules.md");
mkdirSync(dirname(dest), { recursive: true });
if (existsSync(src)) {
  copyFileSync(src, dest);
  console.log("sync-docs: copied docs/x-rules.md");
} else {
  console.log("sync-docs: docs/x-rules.md not found, using committed copy");
}
