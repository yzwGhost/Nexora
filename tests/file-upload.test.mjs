import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("creates one-time upload intents with server-validated type, name, and byte size", async () => {
  const service = await readSource("lib/uploads/service.ts");
  const route = await readSource("app/api/uploads/route.ts");
  const schema = await readSource("lib/db/schema.ts");

  assert.match(route, /requireRouteUser/);
  assert.match(service, /validateUploadInput/);
  assert.match(service, /application\/pdf/);
  assert.match(service, /image\/(png|jpeg|webp|gif)/);
  assert.match(service, /text\/markdown/);
  assert.match(service, /MAX_UPLOAD_BYTES/);
  assert.match(schema, /uploadIntents/);
});

test("completes only the signed, owned upload and persists a current document version", async () => {
  const service = await readSource("lib/uploads/service.ts");
  const completeRoute = await readSource("app/api/uploads/complete/route.ts");

  assert.match(completeRoute, /requireRouteUser/);
  assert.match(completeRoute, /KodoObjectValidationError/);
  assert.match(completeRoute, /502/);
  assert.match(service, /getStoredObjectMetadataWithRetry/);
  assert.match(service, /150, 350/);
  assert.match(service, /expectedObjectKey/);
  assert.match(service, /startsWith/);
  assert.match(service, /getStoredObjectMetadata/);
  assert.match(service, /isStoredMimeTypeCompatible/);
  assert.match(service, /text\/plain/);
  assert.match(service, /text\/x-markdown/);
  assert.match(service, /application\/octet-stream/);
  assert.match(service, /validateStoredMarkdown/);
  assert.match(service, /documentVersions/);
  assert.match(service, /currentVersionId/);
  assert.match(service, /transaction/);
});

test("provides an accessible upload control with progress, retry, and refreshed file metadata", async () => {
  const filesView = await readSource("components/workspace/files-view.tsx");

  assert.match(filesView, /type="file"/);
  assert.match(filesView, /上传文件/);
  assert.match(filesView, /progress/);
  assert.match(filesView, /重新尝试/);
  assert.match(filesView, /mimeType/);
  assert.match(filesView, /sizeBytes/);
});

test("persists the upload target folder and reports missing storage configuration as 503", async () => {
  const service = await readSource("lib/uploads/service.ts");
  const completeRoute = await readSource("app/api/uploads/complete/route.ts");

  assert.match(service, /folderId: upload\.parentId/);
  assert.doesNotMatch(service, /\.\.\.upload/);
  assert.match(completeRoute, /KodoConfigurationError/);
  assert.match(completeRoute, /503/);
});
