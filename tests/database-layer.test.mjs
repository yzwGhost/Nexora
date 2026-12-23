import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("keeps only account and game tables in the Drizzle schema", async () => {
  const schema = await readSource("lib/db/schema.ts");

  for (const table of ["users", "sessions", "miningSessions", "oreInventory"]) {
    assert.match(schema, new RegExp(`export const ${table} = sqliteTable`));
  }
  for (const legacy of ["folders", "imageCategories", "documents", "imageActivities", "documentVersions", "uploadIntents", "markdownSearch", "storageCleanupQueue"]) {
    assert.doesNotMatch(schema, new RegExp(`export const ${legacy} = sqliteTable`));
  }

  assert.match(schema, /uniqueIndex\("users_username_unique"\)/);
  assert.match(schema, /uniqueIndex\("mining_sessions_active_key_unique"\)/);
  assert.match(schema, /index\("mining_sessions_user_status_ends_index"\)/);
  assert.match(schema, /index\("mining_sessions_user_completed_index"\)/);
  assert.match(schema, /primaryKey\(\{ columns: \[table\.userId, table\.oreId\] \}\)/);
  assert.match(schema, /ore_id.*ORE_IDS/);
  assert.match(schema, /references\(\(\) => users\.id, \{ onDelete: "cascade" \}\)/);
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

test("uses a repeatable Drizzle migration configuration", async () => {
  const config = await readSource("drizzle.config.ts");

  assert.match(config, /dialect:\s*"turso"/);
  assert.match(config, /schema:\s*"\.\/lib\/db\/schema\.ts"/);
  assert.match(config, /out:\s*"\.\/drizzle"/);
});
