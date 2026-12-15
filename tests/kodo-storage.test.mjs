import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("keeps Kodo credentials in a server-only module and validates configuration", async () => {
  const storage = await readSource("lib/kodo/client.ts");
  const env = await readSource(".env.example");

  assert.match(storage, /import "server-only"/);
  for (const variable of ["QINIU_ACCESS_KEY", "QINIU_SECRET_KEY", "QINIU_BUCKET", "QINIU_UPLOAD_HOST", "QINIU_PRIVATE_DOMAIN"]) assert.match(storage, new RegExp(variable));
  assert.match(storage, /KodoConfigurationError/);
  assert.doesNotMatch(storage, /NEXT_PUBLIC_QINIU/);
  assert.match(env, /QINIU_SECRET_KEY=$/m);
});

test("uses the planned user-scoped version object key and short-lived signatures", async () => {
  const storage = await readSource("lib/kodo/client.ts");

  assert.match(storage, /nexora\/\$\{userId\}\/\$\{documentId\}\/versions/);
  assert.match(storage, /UPLOAD_TOKEN_TTL_SECONDS/);
  assert.match(storage, /PRIVATE_URL_TTL_SECONDS/);
  assert.match(storage, /uploadToken/);
  assert.match(storage, /privateDownloadUrl/);
  assert.match(storage, /mimeLimit/);
  assert.match(storage, /fsizeLimit/);
});

test("protects upload credentials and private read URLs behind authenticated ownership checks", async () => {
  const uploadRoute = await readSource("app/api/storage/upload-token/route.ts");
  const readRoute = await readSource("app/api/storage/read-url/route.ts");
  const service = await readSource("lib/kodo/service.ts");

  assert.match(uploadRoute, /requireRouteUser/);
  assert.match(readRoute, /requireRouteUser/);
  assert.match(service, /eq\(documents\.userId, userId\)/);
  assert.match(service, /eq\(documentVersions\.documentId, documentId\)/);
  assert.doesNotMatch(uploadRoute, /secretKey/i);
  assert.doesNotMatch(readRoute, /secretKey/i);
});
