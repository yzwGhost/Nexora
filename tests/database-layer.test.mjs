import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("defines the planned Turso tables and indexes in one Drizzle schema", async () => {
  const schema = await readSource("lib/db/schema.ts");

  for (const table of ["users", "sessions", "folders", "documents", "documentVersions", "markdownSearch"]) {
    assert.match(schema, new RegExp(`export const ${table} = sqliteTable`));
  }

  assert.match(schema, /uniqueIndex\("users_username_unique"\)/);
  assert.match(schema, /uniqueIndex\("document_versions_document_version_unique"\)/);
  assert.match(schema, /index\("folders_user_parent_index"\)/);
  assert.match(schema, /index\("documents_user_folder_index"\)/);
  assert.match(schema, /references\(\(\) => users\.id/);
});

test("keeps Turso credentials server-only and validates configuration before connecting", async () => {
  const client = await readSource("lib/db/client.ts");
  const healthRoute = await readSource("app/api/health/database/route.ts");

  assert.match(client, /import "server-only"/);
  assert.match(client, /TURSO_DATABASE_URL/);
  assert.match(client, /TURSO_AUTH_TOKEN/);
  assert.match(client, /Database configuration is incomplete/);
  assert.doesNotMatch(client, /NEXT_PUBLIC_TURSO/);
  assert.match(healthRoute, /database_not_configured/);
  assert.match(healthRoute, /select 1 as health/);
  assert.doesNotMatch(healthRoute, /TURSO_AUTH_TOKEN/);
});

test("provides a repeatable Drizzle migration configuration without committed secrets", async () => {
  const config = await readSource("drizzle.config.ts");
  const envExample = await readSource(".env.example");

  assert.match(config, /dialect:\s*"turso"/);
  assert.match(config, /schema:\s*"\.\/lib\/db\/schema\.ts"/);
  assert.match(config, /out:\s*"\.\/drizzle"/);
  assert.match(envExample, /TURSO_DATABASE_URL=$/m);
  assert.match(envExample, /TURSO_AUTH_TOKEN=$/m);
});
