import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
const canVerifyMetadata = Boolean(initialPassword && process.env.NEXTAUTH_SECRET);

test.use({ screenshot: "off", trace: "off" });

test("creates, moves, and soft-deletes user-scoped metadata", async ({ context }) => {
  test.skip(!canVerifyMetadata, "Local authentication secrets are required for metadata verification.");
  const login = await context.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } });
  expect(login.status()).toBe(200);

  const rootName = `e2e-folder-${Date.now()}`;
  const rootResponse = await context.request.post("/api/metadata/folders", { data: { name: rootName } });
  expect(rootResponse.status()).toBe(201);
  const root = (await rootResponse.json()).folder as { id: string };

  try {
    const childResponse = await context.request.post("/api/metadata/folders", { data: { name: "child", parentId: root.id } });
    expect(childResponse.status()).toBe(201);
    const child = (await childResponse.json()).folder as { id: string };
    const siblingResponse = await context.request.post("/api/metadata/folders", { data: { name: "sibling", parentId: root.id } });
    expect(siblingResponse.status()).toBe(201);
    const sibling = (await siblingResponse.json()).folder as { id: string };

    const duplicate = await context.request.post("/api/metadata/folders", { data: { name: "child", parentId: root.id } });
    expect(duplicate.status()).toBe(409);
    const renamed = await context.request.patch(`/api/metadata/folders/${child.id}`, { data: { name: "child-renamed" } });
    expect(renamed.status()).toBe(200);
    const moved = await context.request.patch(`/api/metadata/folders/${child.id}`, { data: { parentId: sibling.id } });
    expect(moved.status()).toBe(200);

    const documentResponse = await context.request.post("/api/metadata/documents", { data: { kind: "markdown", mimeType: "text/markdown", name: "notes.md", parentId: child.id } });
    expect(documentResponse.status()).toBe(201);

    const invalidMove = await context.request.patch(`/api/metadata/folders/${root.id}`, { data: { parentId: child.id } });
    expect(invalidMove.status()).toBe(409);

    const contents = await context.request.get(`/api/metadata/folders?folderId=${child.id}`);
    expect(contents.status()).toBe(200);
    await expect(contents.json()).resolves.toEqual(expect.objectContaining({ breadcrumbs: expect.arrayContaining([expect.objectContaining({ id: root.id }), expect.objectContaining({ id: sibling.id })]), documents: [expect.objectContaining({ name: "notes.md" })] }));
  } finally {
    const deleted = await context.request.delete(`/api/metadata/folders/${root.id}`);
    expect(deleted.status()).toBe(200);
  }
});
