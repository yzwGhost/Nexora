import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@libsql/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
const expectedTables = ["users", "sessions", "mining_sessions", "ore_inventory"];
const legacyTables = ["folders", "image_categories", "documents", "image_activities", "document_versions", "upload_intents", "markdown_search", "storage_cleanup_queue", "markdown_fts"];

test(
  "configured Turso database has the expected migrated game schema",
  { skip: !url || !authToken },
  async () => {
    const client = createClient({ authToken, url });

    try {
      const tableRows = await client.execute("select name from sqlite_master where type = 'table'");
      const actualTables = tableRows.rows.map((row) => String(row.name));
      for (const table of expectedTables) {
        assert.ok(actualTables.includes(table), `expected ${table} to exist`);
      }
      for (const table of legacyTables) {
        assert.ok(!actualTables.includes(table), `expected legacy table ${table} to be removed`);
      }

      const migrationResult = await client.execute("select count(*) as count from __drizzle_migrations");
      assert.equal(Number(migrationResult.rows[0].count), 10);
    } finally {
      await client.close();
    }
  },
);
