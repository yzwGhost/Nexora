import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@libsql/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
const expectedTables = ["users", "sessions", "folders", "documents", "document_versions", "markdown_search"];

test(
  "configured Turso database has the initial empty schema",
  { skip: !url || !authToken },
  async () => {
    const client = createClient({ authToken, url });

    try {
      const tableRows = await client.execute("select name from sqlite_master where type = 'table'");
      const actualTables = tableRows.rows.map((row) => String(row.name));
      for (const table of expectedTables) {
        assert.ok(actualTables.includes(table), `expected ${table} to exist`);
        const result = await client.execute(`select count(*) as count from ${table}`);
        assert.equal(Number(result.rows[0].count), 0, `expected ${table} to be empty`);
      }

      const migrationResult = await client.execute("select count(*) as count from __drizzle_migrations");
      assert.equal(Number(migrationResult.rows[0].count), 1);
    } finally {
      await client.close();
    }
  },
);
