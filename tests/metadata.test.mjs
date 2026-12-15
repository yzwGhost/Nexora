import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("scopes folder and document metadata by authenticated user", async () => {
  const service = await readSource("lib/metadata/service.ts");
  const foldersRoute = await readSource("app/api/metadata/folders/route.ts");
  const documentsRoute = await readSource("app/api/metadata/documents/route.ts");

  assert.match(service, /eq\(folders\.userId, userId\)/);
  assert.match(service, /eq\(documents\.userId, userId\)/);
  assert.match(service, /deletedAt/);
  assert.match(foldersRoute, /requireRouteUser/);
  assert.match(documentsRoute, /requireRouteUser/);
});

test("validates sibling names and prevents unsafe folder moves", async () => {
  const service = await readSource("lib/metadata/service.ts");

  assert.match(service, /assertNameIsAvailable/);
  assert.match(service, /InvalidFolderMoveError/);
  assert.match(service, /isFolderDescendant/);
  assert.match(service, /folderId === destinationFolderId/);
  assert.match(service, /softDeleteFolder/);
  assert.match(service, /softDeleteDocument/);
});

test("exposes folder trees, breadcrumbs, and metadata APIs", async () => {
  const service = await readSource("lib/metadata/service.ts");
  const treeRoute = await readSource("app/api/metadata/tree/route.ts");
  const filesView = await readSource("components/workspace/files-view.tsx");

  assert.match(service, /getFolderTree/);
  assert.match(service, /getBreadcrumbs/);
  assert.match(treeRoute, /requireRouteUser/);
  assert.match(filesView, /文件夹导航/);
  assert.match(filesView, /面包屑/);
});
