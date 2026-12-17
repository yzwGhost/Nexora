import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("auto-saves Markdown by overwriting the current stored object in one database transaction", async () => {
  const service = await readSource("lib/editor/service.ts");
  const saveRoute = await readSource("app/api/documents/[documentId]/save/route.ts");
  const editRoute = await readSource("app/api/documents/[documentId]/edit/route.ts");
  const schema = await readSource("lib/db/schema.ts");

  assert.match(saveRoute, /requireRouteUser/);
  assert.match(editRoute, /requireRouteUser/);
  assert.doesNotMatch(saveRoute, /409|expectedVersionNumber/);
  assert.match(service, /buildObjectKey\(userId, documentId, currentVersion\.versionNumber, "text\/markdown"\)/);
  assert.match(service, /deleteStoredObject\(currentVersion\.storageKey\)/);
  assert.match(service, /createUploadCredentialForKey/);
  assert.match(service, /await uploadMarkdownObject\(credential, input\.content, document\.name\)/);
  assert.match(service, /database\.transaction\(async \(transaction\)/);
  assert.match(service, /transaction\.update\(documentVersions\)/);
  assert.match(service, /transaction\.update\(documents\)\.set\(\{ sizeBytes: contentBytes, updatedAt: now \}/);
  assert.match(service, /markdownSearch/);
  assert.match(service, /onConflictDoUpdate/);
  assert.match(service, /contentHash/);
  assert.doesNotMatch(service, /expectedVersionNumber|EditorConflictError/);
  assert.match(schema, /storageCleanupQueue/);
});

test("provides debounced autosave, live preview, and preview/edit mode switching in the document drawer", async () => {
  const view = await readSource("components/workspace/preview-dialog.tsx");
  const filesView = await readSource("components/workspace/files-view.tsx");
  const markdown = await readSource("components/workspace/markdown-content.tsx");
  const css = await readSource("app/globals.css");

  assert.match(view, /<textarea/);
  assert.match(view, /aria-label="Markdown 编辑器"/);
  assert.match(view, /MarkdownContent/);
  assert.match(view, /AUTOSAVE_DELAY_MS/);
  assert.match(view, /window\.setTimeout\(\(\) => \{ void persist\(content\); \}, AUTOSAVE_DELAY_MS\)/);
  assert.match(view, /预览/);
  assert.match(view, /编辑/);
  assert.match(filesView, /新建 Markdown 文档/);
  assert.doesNotMatch(view, /历史版本|版本冲突|expectedVersionNumber|重新加载远端|保留本地副本/);
  assert.match(markdown, /ReactMarkdown/);
  assert.match(markdown, /rehypeHighlight/);
  assert.match(css, /\.editor-textarea/);
});
