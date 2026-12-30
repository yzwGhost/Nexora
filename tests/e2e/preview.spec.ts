import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
const canVerifyPreview = Boolean(initialPassword && process.env.NEXTAUTH_SECRET);

test.use({ screenshot: "off", trace: "off" });

test("rejects anonymous preview and download requests", async ({ request }) => {
  expect((await request.get("/api/documents/not-authorized/preview")).status()).toBe(401);
  expect((await request.get("/api/documents/not-authorized/download")).status()).toBe(401);
});

test("rejects missing or tampered document and version identifiers", async ({ context }) => {
  test.skip(!canVerifyPreview, "Local authentication secrets are required for preview access verification.");
  const login = await context.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } });
  expect(login.status()).toBe(200);

  expect((await context.request.get("/api/documents/not-a-document/preview")).status()).toBe(404);
  expect((await context.request.get("/api/documents/not-a-document/download")).status()).toBe(404);

  const created = await context.request.post("/api/metadata/documents", { data: { kind: "markdown", mimeType: "text/markdown", name: `preview-e2e-${Date.now()}.md` } });
  expect(created.status()).toBe(201);
  const document = (await created.json()).document as { id: string };
  try {
    expect((await context.request.get(`/api/documents/${document.id}/preview?versionId=not-a-version`)).status()).toBe(404);
    expect((await context.request.get(`/api/documents/${document.id}/download?versionId=not-a-version`)).status()).toBe(404);
  } finally {
    await context.request.delete(`/api/metadata/documents/${document.id}`);
  }
});
