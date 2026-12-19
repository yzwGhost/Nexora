import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("removes manual version history and restores in favor of real-time autosave", async () => {
  await assert.rejects(readSource("lib/versions/service.ts"));
  await assert.rejects(readSource("app/api/documents/[documentId]/versions/route.ts"));
  await assert.rejects(readSource("app/api/documents/[documentId]/versions/[versionId]/restore/route.ts"));
  const editor = await readSource("components/workspace/document-view.tsx");
  const preview = await readSource("components/workspace/document-view.tsx");
  assert.doesNotMatch(editor, /历史版本|版本冲突|expectedVersionNumber/);
  assert.match(editor, /AUTOSAVE_DELAY_MS/);
  assert.doesNotMatch(preview, /版本历史|恢复为新的当前版本|versions\//);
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
  assert.match(shell, /data-trash-button/);
  assert.match(shell, /aria-label="回收站"/);
  assert.doesNotMatch(shell, /label: "回收站"/);
});

test("searches names and Markdown text with FTS5 trigram and short-query fallback", async () => {
  const search = await readSource("lib/search/service.ts");
  const route = await readSource("app/api/search/route.ts");
  const migration = await readSource("drizzle/0003_markdown_fts.sql");
  const view = await readSource("components/workspace/files-view.tsx");
  const preview = await readSource("components/workspace/document-view.tsx");

  assert.match(search, /name LIKE \? ESCAPE/);
  assert.doesNotMatch(search, /markdown_fts|markdown_search|plain_text|SEARCH_FTS_MIN_LENGTH/);
  assert.match(search, /documents WHERE user_id = \? AND deleted_at IS NULL AND library = 'files' AND name LIKE \? ESCAPE/);
  assert.match(route, /requireRouteUser/);
  assert.match(migration, /USING fts5/);
  assert.match(migration, /tokenize='trigram'/);
  assert.match(migration, /CREATE TRIGGER/);
  assert.match(view, /api\/search\?q=/);
  assert.match(view, /placeholder="搜索文件名称"/);
  assert.doesNotMatch(preview, /版本历史|恢复为新的当前版本|\/versions\//);
});
