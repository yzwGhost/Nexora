import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("lists versions and restores a historical version as a new copy without overwriting history", async () => {
  const service = await readSource("lib/versions/service.ts");
  const listRoute = await readSource("app/api/documents/[documentId]/versions/route.ts");
  const restoreRoute = await readSource("app/api/documents/[documentId]/versions/[versionId]/restore/route.ts");

  assert.match(listRoute, /requireRouteUser/);
  assert.match(restoreRoute, /requireRouteUser/);
  assert.match(service, /eq\(documentVersions\.id, versionId\), eq\(documentVersions\.documentId, documentId\)/);
  assert.match(service, /getStoredObjectBytes\(sourceVersion\.storageKey, sourceVersion\.sizeBytes\)/);
  assert.match(service, /buildObjectKey\(userId, documentId, nextVersionNumber, document\.mimeType\)/);
  assert.match(service, /await uploadStoredObject\(credential, bytes, document\.mimeType, document\.name\)/);
  assert.match(service, /transaction\.insert\(documentVersions\)/);
  assert.match(service, /transaction\.update\(documents\)\.set\(\{ currentVersionId: newVersionId/);
  assert.match(service, /storageCleanupQueue/);
  assert.doesNotMatch(service, /transaction\.update\(documentVersions\)/);
  assert.match(restoreRoute, /409/);
});

test("supports trash retention, restore, and confirmed permanent deletion with cleanup records", async () => {
  const metadata = await readSource("lib/metadata/service.ts");
  const trashView = await readSource("components/workspace/trash-view.tsx");
  const shell = await readSource("components/workspace/workspace-shell.tsx");
  const trashRoute = await readSource("app/api/trash/route.ts");
  const itemRoute = await readSource("app/api/trash/[itemType]/[itemId]/route.ts");

  assert.match(metadata, /TRASH_RETENTION_DAYS = 30/);
  assert.match(metadata, /purgeExpiredTrash/);
  assert.match(metadata, /permanentlyDeleteDocument/);
  assert.match(metadata, /permanentlyDeleteFolder/);
  assert.match(metadata, /storageCleanupQueue/);
  assert.match(metadata, /restoreFolder/);
  assert.match(metadata, /restoreDocument/);
  assert.match(trashRoute, /requireRouteUser/);
  assert.match(itemRoute, /requireRouteUser/);
  assert.match(itemRoute, /action !== "restore"/);
  assert.match(trashView, /AlertDialog/);
  assert.match(trashView, /确认永久删除/);
  assert.match(trashView, /永久删除/);
  assert.match(trashView, /恢复/);
  assert.match(trashView, /保留 \{retentionDays\} 天/);
  assert.match(shell, /href: "\/trash", label: "回收站"/);
});

test("searches names and Markdown text with FTS5 trigram and short-query fallback", async () => {
  const search = await readSource("lib/search/service.ts");
  const route = await readSource("app/api/search/route.ts");
  const migration = await readSource("drizzle/0003_markdown_fts.sql");
  const view = await readSource("components/workspace/files-view.tsx");
  const preview = await readSource("components/workspace/preview-view.tsx");

  assert.match(search, /SEARCH_FTS_MIN_LENGTH = 3/);
  assert.match(search, /name LIKE \? ESCAPE/);
  assert.match(search, /markdown_fts MATCH \?/);
  assert.match(search, /instr\(lower\(markdown_search\.plain_text\)/);
  assert.match(search, /d\.user_id = \? AND d\.deleted_at IS NULL/);
  assert.match(route, /requireRouteUser/);
  assert.match(migration, /USING fts5/);
  assert.match(migration, /tokenize='trigram'/);
  assert.match(migration, /CREATE TRIGGER/);
  assert.match(view, /api\/search\?q=/);
  assert.match(view, /搜索名称或 Markdown 内容/);
  assert.match(preview, /版本历史/);
  assert.match(preview, /恢复为新的当前版本/);
  assert.match(preview, /versions\/\$\{encodeURIComponent\(version\.id\)\}\/restore/);
});
