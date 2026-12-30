import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const root = path.resolve(import.meta.dirname, "..");
const expectedTables = ["users", "sessions", "folders", "image_categories", "documents", "image_activities", "document_versions", "markdown_search", "upload_intents", "storage_cleanup_queue", "markdown_fts"];

test("initial migration creates all empty tables and can run repeatedly", async () => {
  const client = createClient({ url: "file::memory:" });
  const database = drizzle({ client });

  try {
    await migrate(database, { migrationsFolder: path.join(root, "drizzle") });
    await migrate(database, { migrationsFolder: path.join(root, "drizzle") });

    const tableRows = await client.execute("select name from sqlite_master where type = 'table'");
    const actualTables = tableRows.rows.map((row) => String(row.name));
    for (const table of expectedTables) {
      assert.ok(actualTables.includes(table), `expected ${table} to exist`);
      const result = await client.execute(`select count(*) as count from ${table}`);
      assert.equal(Number(result.rows[0].count), 0, `expected ${table} to be empty`);
    }

    const migrationResult = await client.execute("select count(*) as count from __drizzle_migrations");
    assert.equal(Number(migrationResult.rows[0].count), 9);
  } finally {
    await client.close();
  }
});
