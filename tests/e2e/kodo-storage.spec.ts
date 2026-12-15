import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
const canVerifyConfiguredStorage = Boolean(initialPassword && process.env.QINIU_ACCESS_KEY && process.env.QINIU_SECRET_KEY && process.env.QINIU_BUCKET && process.env.QINIU_ZONE && process.env.QINIU_UPLOAD_HOST && process.env.QINIU_PRIVATE_DOMAIN);

test.use({ screenshot: "off", trace: "off" });

test("rejects anonymous Kodo credential and private URL requests", async ({ request }) => {
  const upload = await request.post("/api/storage/upload-token", { data: { documentId: "not-authorized" } });
  expect(upload.status()).toBe(401);
  const read = await request.get("/api/storage/read-url?documentId=not-authorized");
  expect(read.status()).toBe(401);
});

test("issues a short-lived upload credential only for an owned document when Kodo is configured", async ({ context }) => {
  test.skip(!canVerifyConfiguredStorage, "Private Kodo configuration is required for live signing verification.");
  const login = await context.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } });
  expect(login.status()).toBe(200);
  const created = await context.request.post("/api/metadata/documents", { data: { kind: "markdown", mimeType: "text/markdown", name: `kodo-e2e-${Date.now()}.md` } });
  expect(created.status()).toBe(201);
  const document = (await created.json()).document as { id: string };
  try {
    const credential = await context.request.post("/api/storage/upload-token", { data: { documentId: document.id } });
    expect(credential.status()).toBe(200);
    await expect(credential.json()).resolves.toEqual(expect.objectContaining({ expiresAt: expect.any(String), key: expect.stringContaining(`nexora/`), token: expect.any(String), uploadHost: expect.any(String) }));
  } finally {
    await context.request.delete(`/api/metadata/documents/${document.id}`);
  }
});
