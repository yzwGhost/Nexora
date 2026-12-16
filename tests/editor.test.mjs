import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("saves Markdown through version checks, Kodo object write, then one database transaction", async () => {
  const service = await readSource("lib/editor/service.ts");
  const saveRoute = await readSource("app/api/documents/[documentId]/save/route.ts");
  const editRoute = await readSource("app/api/documents/[documentId]/edit/route.ts");
  const schema = await readSource("lib/db/schema.ts");

  assert.match(saveRoute, /requireRouteUser/);
  assert.match(editRoute, /requireRouteUser/);
  assert.match(saveRoute, /409/);
  assert.match(saveRoute, /remote: error\.remote/);
  assert.match(service, /currentVersionNumber !== input\.expectedVersionNumber/);
  assert.match(service, /createUploadCredentialForKey/);
  assert.match(service, /await uploadMarkdownObject\(credential, input\.content, document\.name\)/);
  assert.match(service, /database\.transaction\(async \(transaction\)/);
  assert.match(service, /transaction\.insert\(documentVersions\)/);
  assert.match(service, /transaction\.update\(documents\)\.set\(\{ currentVersionId: versionId/);
  assert.match(service, /markdownSearch/);
  assert.match(service, /onConflictDoUpdate/);
  assert.match(service, /storageCleanupQueue/);
  assert.match(service, /recordPendingCleanup\(userId, storageKey/);
  assert.match(service, /contentHash/);
  assert.match(schema, /storageCleanupQueue/);
});

test("provides explicit save, live preview, and both conflict recovery choices", async () => {
  const view = await readSource("components/workspace/editor-view.tsx");
  const filesView = await readSource("components/workspace/files-view.tsx");
  const markdown = await readSource("components/workspace/markdown-content.tsx");
  const css = await readSource("app/globals.css");

  assert.match(view, /<textarea/);
  assert.match(view, /aria-label="Markdown 编辑器"/);
  assert.match(view, /"保存"/);
  assert.match(view, /MarkdownContent/);
  assert.match(view, /expectedVersionNumber/);
  assert.match(view, /409/);
  assert.match(view, /重新加载远端/);
  assert.match(view, /保留本地副本/);
  assert.match(view, /远端已是 v/);
  assert.match(view, /toLocaleString\("zh-CN"\)/);
  assert.match(view, /createObjectURL/);
  assert.match(view, /新建 Markdown 文档/);
  assert.match(markdown, /ReactMarkdown/);
  assert.match(markdown, /rehypeHighlight/);
  assert.match(filesView, /\/editor\?documentId=/);
  assert.match(filesView, />编辑<\/Link>/);
  assert.match(css, /\.editor-textarea/);
  assert.match(css, /\.editor-conflict/);
});
