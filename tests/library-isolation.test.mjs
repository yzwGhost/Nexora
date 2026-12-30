import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("separates file and image libraries in schema and migration", async () => {
  const schema = await readSource("lib/db/schema.ts");
  const migration = await readSource("drizzle/0007_library_isolation.sql");
  const journal = JSON.parse(await readSource("drizzle/meta/_journal.json"));

  assert.match(schema, /documentLibraries = \["files", "images"\]/);
  assert.match(schema, /library: text\("library", \{ enum: documentLibraries \}\)\.notNull\(\)\.default\("files"\)/);
  assert.match(migration, /ALTER TABLE `documents` ADD `library` text DEFAULT 'files' NOT NULL/);
  assert.match(migration, /ALTER TABLE `upload_intents` ADD `library` text DEFAULT 'files' NOT NULL/);
  assert.match(migration, /UPDATE `documents` SET `library` = 'images' WHERE `kind` = 'image'/);
  assert.ok(journal.entries.some((entry) => entry.tag === "0007_library_isolation"));
});

test("scopes file library queries to files and image library queries to images", async () => {
  const [metadata, search, overview, images] = await Promise.all([
    readSource("lib/metadata/service.ts"),
    readSource("lib/search/service.ts"),
    readSource("lib/overview/service.ts"),
    readSource("lib/images/service.ts"),
  ]);

  assert.match(metadata, /activeDocumentScope = \(userId: string, library: DocumentLibrary = "files"\)/);
  assert.match(metadata, /eq\(documents\.library, library\)/);
  assert.match(metadata, /assertNameIsAvailable\(userId: string, name: string, parentId: string \| null \| undefined, excludeId\?: string, library: DocumentLibrary = "files"\)/);
  assert.match(metadata, /library === "files" \? await database\.select/);
  assert.match(metadata, /update\(documents\)\.set\(\{ deletedAt: new Date\(\), updatedAt: new Date\(\) \}\)\.where\(and\(eq\(documents\.userId, userId\), isNull\(documents\.deletedAt\), eq\(documents\.id, documentId\)\)\)/);
  assert.match(metadata, /document\.library === "images" \? null : document\.folderId/);
  assert.match(metadata, /document\.id, document\.library\)/);
  assert.match(search, /deleted_at IS NULL AND library = 'files' AND name LIKE/);
  assert.match(overview, /eq\(documents\.library, "files"\)/);
  assert.match(overview, /deleted_at is null and library = 'files' and kind = 'markdown'/);
  assert.match(overview, /deleted_at is null and library = 'files'\) as total_documents/);
  assert.match(overview, /const activityScope = and\(eq\(documents\.userId, userId\), isNull\(documents\.deletedAt\)\)/);
  assert.match(images, /eq\(documents\.library, "images"\)/);
});

test("tags image library uploads and keeps them out of file library uploads", async () => {
  const [uploads, imagesView, filesView] = await Promise.all([
    readSource("lib/uploads/service.ts"),
    readSource("components/workspace/images-view.tsx"),
    readSource("components/workspace/files-view.tsx"),
  ]);

  assert.match(uploads, /library\?: unknown/);
  assert.match(uploads, /library: DocumentLibrary/);
  assert.match(uploads, /const library = input\.library === undefined \? "files" : input\.library/);
  assert.match(uploads, /library === "images" && accepted\.kind !== "image"/);
  assert.match(uploads, /library === "images" && input\.parentId !== undefined && input\.parentId !== null/);
  assert.match(uploads, /assertNameIsAvailable\(userId, upload\.name, upload\.parentId, undefined, upload\.library\)/);
  assert.match(uploads, /library: upload\.library/);
  assert.match(uploads, /assertNameIsAvailable\(userId, intent\.name, intent\.folderId, undefined, intent\.library\)/);
  assert.match(uploads, /library: intent\.library/);
  assert.match(imagesView, /library: "images"/);
  assert.doesNotMatch(filesView, /library: "images"/);
});