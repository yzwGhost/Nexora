import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const root = path.resolve(import.meta.dirname, "..");
const migrationsFolder = path.join(root, "drizzle");
const gameTables = ["mining_sessions", "ore_inventory", "sessions", "users"];
const legacyTables = [
  "document_versions",
  "documents",
  "folders",
  "image_activities",
  "image_categories",
  "markdown_fts",
  "markdown_search",
  "storage_cleanup_queue",
  "upload_intents",
];

async function listTables(client) {
  const result = await client.execute(
    "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name != '__drizzle_migrations'",
  );
  return result.rows.map((row) => String(row.name)).sort();
}

async function execute(client, sql, args = []) {
  await client.execute({ args, sql });
}

test("game migration leaves only account and game tables and can run repeatedly", async () => {
  const client = createClient({ url: "file::memory:" });
  const database = drizzle({ client });

  try {
    await migrate(database, { migrationsFolder });
    await migrate(database, { migrationsFolder });

    assert.deepEqual(await listTables(client), gameTables);
    const migrationResult = await client.execute("select count(*) as count from __drizzle_migrations");
    assert.equal(Number(migrationResult.rows[0].count), 10);

    for (const table of gameTables) {
      const result = await client.execute(`select count(*) as count from ${table}`);
      assert.equal(Number(result.rows[0].count), 0, `expected ${table} to be empty`);
    }
  } finally {
    await client.close();
  }
});

test("migration removes legacy workspace data while preserving users and adding game tables", async () => {
  const tempRoot = await mkdtemp(path.join(tmpdir(), "nexora-legacy-migrations-"));
  const legacyFolder = path.join(tempRoot, "drizzle");
  const client = createClient({ url: "file::memory:" });
  const database = drizzle({ client });

  try {
    await mkdir(path.join(legacyFolder, "meta"), { recursive: true });
    const journal = JSON.parse(await readFile(path.join(migrationsFolder, "meta", "_journal.json"), "utf8"));
    const legacyJournal = { ...journal, entries: journal.entries.filter((entry) => entry.idx < 9) };
    for (const entry of legacyJournal.entries) {
      const fileName = `${entry.tag}.sql`;
      await copyFile(path.join(migrationsFolder, fileName), path.join(legacyFolder, fileName));
    }
    await writeFile(path.join(legacyFolder, "meta", "_journal.json"), JSON.stringify(legacyJournal, null, 2));

    await migrate(database, { migrationsFolder: legacyFolder });
    const now = 1_798_000_000_000;
    await execute(client, "insert into users (id, username, password_hash, avatar_url, created_at, updated_at) values (?, ?, ?, ?, ?, ?)", ["user-1", "legacy-owner", "hash", null, now, now]);
    await execute(client, "insert into folders (id, user_id, parent_id, name, created_at, updated_at, deleted_at) values (?, ?, ?, ?, ?, ?, ?)", ["folder-root", "user-1", null, "工作", now, now, null]);
    await execute(client, "insert into folders (id, user_id, parent_id, name, created_at, updated_at, deleted_at) values (?, ?, ?, ?, ?, ?, ?)", ["folder-child", "user-1", "folder-root", "项目", now, now, null]);
    await execute(client, "insert into image_categories (id, user_id, name, color, sort_order, created_at) values (?, ?, ?, ?, ?, ?)", ["category-1", "user-1", "风景", "#7FD88F", 0, now]);
    await execute(client, "insert into documents (id, user_id, folder_id, name, kind, mime_type, size_bytes, library, image_category_id, image_favorite, image_note, current_version_id, deleted_at, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", ["doc-1", "user-1", "folder-child", "旧文档", "markdown", "text/markdown", 12, "files", null, 0, "", null, null, now, now]);
    await execute(client, "insert into documents (id, user_id, folder_id, name, kind, mime_type, size_bytes, library, image_category_id, image_favorite, image_note, current_version_id, deleted_at, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", ["image-1", "user-1", null, "旧图片", "image", "image/png", 24, "images", "category-1", 1, "旧备注", null, null, now, now]);
    await execute(client, "insert into document_versions (id, document_id, version_number, storage_key, size_bytes, content_hash, created_at) values (?, ?, ?, ?, ?, ?, ?)", ["version-1", "doc-1", 1, "files/doc-1/v1", 12, null, now]);
    await execute(client, "update documents set current_version_id = ? where id = ?", ["version-1", "doc-1"]);
    await execute(client, "insert into image_activities (id, user_id, document_id, document_name, action, detail, created_at) values (?, ?, ?, ?, ?, ?, ?)", ["activity-1", "user-1", "image-1", "旧图片", "note", "更新备注", now]);
    await execute(client, "insert into upload_intents (id, user_id, document_id, folder_id, name, kind, mime_type, size_bytes, library, expected_object_key, expires_at, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", ["intent-1", "user-1", "doc-2", "folder-child", "上传中", "markdown", "text/markdown", 5, "files", "files/doc-2/upload", now + 60_000, now]);
    await execute(client, "insert into markdown_search (document_id, plain_text, updated_at) values (?, ?, ?)", ["doc-1", "旧文档正文", now]);
    await execute(client, "insert into storage_cleanup_queue (id, user_id, storage_key, reason, created_at) values (?, ?, ?, ?, ?)", ["cleanup-1", "user-1", "files/doc-1/v0", "permanent-delete-document", now]);

    const beforeTables = await listTables(client);
    for (const table of legacyTables.slice(0, 8)) {
      assert.ok(beforeTables.includes(table), `expected legacy table ${table} before migration`);
    }

    await migrate(database, { migrationsFolder });

    assert.deepEqual(await listTables(client), gameTables);
    const tables = await client.execute("select name from sqlite_master where type = 'table'");
    const actualTables = tables.rows.map((row) => String(row.name));
    for (const table of legacyTables) {
      assert.ok(!actualTables.includes(table), `expected legacy table ${table} to be removed`);
    }

    const users = await client.execute("select username from users");
    assert.deepEqual(users.rows.map((row) => String(row.username)), ["legacy-owner"]);
    for (const table of ["mining_sessions", "ore_inventory", "sessions"]) {
      const result = await client.execute(`select count(*) as count from ${table}`);
      assert.equal(Number(result.rows[0].count), 0, `expected ${table} to be empty`);
    }
    const migrationResult = await client.execute("select count(*) as count from __drizzle_migrations");
    assert.equal(Number(migrationResult.rows[0].count), 10);
  } finally {
    await client.close();
    await rm(tempRoot, { force: true, recursive: true });
  }
});
