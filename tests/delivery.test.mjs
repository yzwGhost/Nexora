import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("every protected upload, preview, download, edit, version, trash, search, and metadata API verifies the session", async () => {
  const routes = [
    "app/api/uploads/route.ts",
    "app/api/uploads/complete/route.ts",
    "app/api/documents/[documentId]/preview/route.ts",
    "app/api/documents/[documentId]/download/route.ts",
    "app/api/documents/[documentId]/edit/route.ts",
    "app/api/documents/[documentId]/save/route.ts",
    "app/api/documents/[documentId]/versions/route.ts",
    "app/api/documents/[documentId]/versions/[versionId]/restore/route.ts",
    "app/api/storage/read-url/route.ts",
    "app/api/storage/upload-token/route.ts",
    "app/api/storage/usage/route.ts",
    "app/api/metadata/folders/route.ts",
    "app/api/metadata/folders/[folderId]/route.ts",
    "app/api/metadata/documents/route.ts",
    "app/api/metadata/documents/[documentId]/route.ts",
    "app/api/metadata/tree/route.ts",
    "app/api/trash/route.ts",
    "app/api/trash/[itemType]/[itemId]/route.ts",
    "app/api/search/route.ts",
  ];
  for (const route of routes) {
    const source = await readSource(route);
    assert.match(source, /requireRouteUser/, `${route} must require an authenticated user`);
  }
});

test("keeps secrets out of git and documents controlled reliability errors", async () => {
  const gitignore = await readSource(".gitignore");
  const envExample = await readSource(".env.example");
  const completeRoute = await readSource("app/api/uploads/complete/route.ts");
  const uploadRoute = await readSource("app/api/uploads/route.ts");
  const healthRoute = await readSource("app/api/health/database/route.ts");
  const editor = await readSource("components/workspace/editor-view.tsx");
  const css = await readSource("app/globals.css");

  assert.match(gitignore, /\.env\*/);
  assert.match(gitignore, /!\.env\.example/);
  for (const variable of ["NEXTAUTH_SECRET", "INITIAL_ADMIN_PASSWORD", "TURSO_AUTH_TOKEN", "QINIU_SECRET_KEY"]) {
    assert.match(envExample, new RegExp(`^${variable}=$`, "m"));
  }
  assert.match(completeRoute, /KodoConfigurationError/);
  assert.match(completeRoute, /503/);
  assert.match(uploadRoute, /KodoConfigurationError/);
  assert.match(uploadRoute, /503/);
  assert.doesNotMatch(healthRoute, /TURSO_AUTH_TOKEN\s*\)/);
  assert.match(editor, /导出 Markdown/);
  assert.doesNotMatch(css, /filter:\s*invert/);
});

test("documents dual-device acceptance, data export, backup, and credential rotation", async () => {
  const delivery = await readSource("docs/DELIVERY.md");
  const readme = await readSource("README.md");

  assert.match(delivery, /双机验收/);
  assert.match(delivery, /tests\/e2e\/delivery\.spec\.ts/);
  assert.match(delivery, /保留本地副本/);
  assert.match(delivery, /数据导出与备份/);
  assert.match(delivery, /turso db dump/);
  assert.match(delivery, /凭证轮换与恢复/);
  assert.match(delivery, /NEXTAUTH_SECRET/);
  assert.match(delivery, /TURSO_AUTH_TOKEN/);
  assert.match(delivery, /QINIU_ACCESS_KEY/);
  assert.match(readme, /docs\/DELIVERY\.md/);
});
