import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
const canVerifyT09 = Boolean(initialPassword && process.env.NEXTAUTH_SECRET);

test.use({ screenshot: "off", trace: "off" });

test("rejects anonymous search, version, and trash requests", async ({ request }) => {
  expect((await request.get("/api/search?q=abc")).status()).toBe(401);
  expect((await request.get("/api/trash")).status()).toBe(401);
  expect((await request.get("/api/documents/not-authorized/versions")).status()).toBe(401);
  expect((await request.post("/api/documents/not-authorized/versions/not-a-version/restore")).status()).toBe(401);
});

test("searches, restores versions, and restores or permanently deletes from trash", async ({ context, page }) => {
  test.setTimeout(90_000);
  test.skip(!canVerifyT09, "Local authentication secrets are required for T09 verification.");
  const login = await context.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } });
  expect(login.status()).toBe(200);

  const name = `t09-e2e-${Date.now()}.md`;
  const created = await context.request.post("/api/metadata/documents", { data: { kind: "markdown", mimeType: "text/markdown", name } });
  expect(created.status()).toBe(201);
  const document = (await created.json()).document as { id: string };
  const keyword = `检索词${Date.now()}`;

  try {
    const v1 = await context.request.post(`/api/documents/${document.id}/save`, { data: { content: `# 版本一\n\n${keyword} 第一版正文。`, expectedVersionNumber: 0 } });
    expect(v1.status()).toBe(200);
    const v1Body = await v1.json();
    const v2 = await context.request.post(`/api/documents/${document.id}/save`, { data: { content: `# 版本二\n\n${keyword} 第二版正文。`, expectedVersionNumber: 1 } });
    expect(v2.status()).toBe(200);

    const versions = await context.request.get(`/api/documents/${document.id}/versions`);
    expect(versions.status()).toBe(200);
    await expect(versions.json()).resolves.toEqual(expect.objectContaining({ versions: expect.arrayContaining([expect.objectContaining({ versionNumber: 2, isCurrent: true }), expect.objectContaining({ versionNumber: 1, isCurrent: false })]) }));

    const filesLoaded = page.waitForResponse((response) => response.url().includes("/api/metadata/folders") && response.ok());
    await page.goto("/files");
    await filesLoaded;
    await page.locator("#file-search").fill(keyword);
    await page.getByRole("button", { name: "搜索", exact: true }).click();
    await expect(page.locator(".search-summary")).toContainText(keyword);
    await expect(page.locator(".file-row", { hasText: name })).toBeVisible();
    await expect(page.locator(".search-snippet")).toContainText(keyword);

    await page.goto(`/preview?documentId=${document.id}`);
    const history = page.locator(".version-history");
    await expect(history).toContainText("版本历史");
    await expect(history).toContainText("v2");
    await expect(history).toContainText("当前");
    await history.getByRole("button", { name: "恢复" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "确认恢复" }).click();
    await expect(history).toContainText("v3", { timeout: 15000 });
    await expect(history.locator("li.current")).toContainText("v3", { timeout: 15000 });

    const restored = await context.request.get(`/api/documents/${document.id}/edit`);
    expect(restored.status()).toBe(200);
    await expect(restored.json()).resolves.toEqual(expect.objectContaining({ content: expect.stringContaining(keyword), version: expect.objectContaining({ versionNumber: 3 }) }));

    const oldVersion = await context.request.get(`/api/documents/${document.id}/preview?versionId=${v1Body.version.id}`);
    expect(oldVersion.status()).toBe(200);
    await expect(oldVersion.json()).resolves.toEqual(expect.objectContaining({ content: expect.stringContaining(keyword), version: expect.objectContaining({ versionNumber: 1 }) }));

    expect((await context.request.delete(`/api/metadata/documents/${document.id}`)).status()).toBe(200);
    const trash = await context.request.get("/api/trash");
    expect(trash.status()).toBe(200);
    await expect(trash.json()).resolves.toEqual(expect.objectContaining({ retentionDays: 30, items: expect.arrayContaining([expect.objectContaining({ id: document.id, type: "document" })]) }));

    await page.goto("/trash");
    const trashRow = page.locator(".trash-row", { hasText: name });
    await expect(trashRow).toBeVisible();
    await expect(page.locator(".trash-retention")).toContainText("30 天");
    await trashRow.getByRole("button", { name: "恢复", exact: true }).click();
    await expect(trashRow).toHaveCount(0);

    expect((await context.request.delete(`/api/metadata/documents/${document.id}`)).status()).toBe(200);
    await page.goto("/trash");
    const permanentRow = page.locator(".trash-row", { hasText: name });
    await expect(permanentRow).toBeVisible();
    await permanentRow.getByRole("button", { name: "永久删除" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "确认永久删除" }).click();
    await expect(permanentRow).toHaveCount(0);
    expect((await context.request.get(`/api/documents/${document.id}/edit`)).status()).toBe(404);
  } finally {
    await context.request.delete(`/api/metadata/documents/${document.id}`);
  }
});

test("restores and permanently deletes a folder subtree from trash", async ({ context }) => {
  test.skip(!canVerifyT09, "Local authentication secrets are required for T09 verification.");
  const login = await context.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } });
  expect(login.status()).toBe(200);

  const folderName = `t09-folder-${Date.now()}`;
  const folderResponse = await context.request.post("/api/metadata/folders", { data: { name: folderName } });
  expect(folderResponse.status()).toBe(201);
  const folder = (await folderResponse.json()).folder as { id: string };
  const docResponse = await context.request.post("/api/metadata/documents", { data: { kind: "markdown", mimeType: "text/markdown", name: "inside.md", parentId: folder.id } });
  expect(docResponse.status()).toBe(201);
  const child = (await docResponse.json()).document as { id: string };

  try {
    expect((await context.request.delete(`/api/metadata/folders/${folder.id}`)).status()).toBe(200);
    const trash = await context.request.get("/api/trash");
    expect(trash.status()).toBe(200);
    await expect(trash.json()).resolves.toEqual(expect.objectContaining({ items: expect.arrayContaining([expect.objectContaining({ id: folder.id, type: "folder" }), expect.objectContaining({ id: child.id, type: "document" })]) }));

    const restored = await context.request.post(`/api/trash/folder/${folder.id}`, { data: { action: "restore" } });
    expect(restored.status()).toBe(200);
    const contents = await context.request.get(`/api/metadata/folders?folderId=${folder.id}`);
    expect(contents.status()).toBe(200);
    await expect(contents.json()).resolves.toEqual(expect.objectContaining({ documents: [expect.objectContaining({ id: child.id })] }));

    expect((await context.request.delete(`/api/metadata/folders/${folder.id}`)).status()).toBe(200);
    const deleted = await context.request.delete(`/api/trash/folder/${folder.id}`);
    expect(deleted.status()).toBe(200);
    const after = await context.request.get("/api/trash");
    const afterBody = await after.json() as { items: Array<{ id: string }> };
    expect(afterBody.items.some((item) => item.id === folder.id || item.id === child.id)).toBe(false);
  } finally {
    await context.request.delete(`/api/metadata/folders/${folder.id}`);
  }
});
