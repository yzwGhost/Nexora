import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
const canVerifyEditor = Boolean(initialPassword && process.env.NEXTAUTH_SECRET);

test.use({ screenshot: "off", trace: "off" });

test("rejects anonymous editor and save requests", async ({ request }) => {
  expect((await request.get("/api/documents/not-authorized/edit")).status()).toBe(401);
  expect((await request.post("/api/documents/not-authorized/save", { data: { content: "# x", expectedVersionNumber: 0 } })).status()).toBe(401);
});

test("saves Markdown and rejects stale saves with conflict choices", async ({ context, page }) => {
  test.skip(!canVerifyEditor, "Local authentication secrets are required for editor verification.");
  const login = await context.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } });
  expect(login.status()).toBe(200);

  const created = await context.request.post("/api/metadata/documents", { data: { kind: "markdown", mimeType: "text/markdown", name: `editor-e2e-${Date.now()}.md` } });
  expect(created.status()).toBe(201);
  const document = (await created.json()).document as { id: string };

  try {
    await page.goto(`/editor?documentId=${document.id}`);
    const textarea = page.locator('textarea[aria-label="Markdown 编辑器"]');
    await expect(textarea).toHaveValue("");
    await textarea.fill("# 第一版\n\n本地首次保存。");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator(".editor-banner.success")).toContainText("已保存为 v1");

    const remoteSave = await context.request.post(`/api/documents/${document.id}/save`, { data: { content: "# 远端版本\n\n来自另一台设备。", expectedVersionNumber: 1 } });
    expect(remoteSave.status()).toBe(200);
    await expect(remoteSave.json()).resolves.toEqual(expect.objectContaining({ version: expect.objectContaining({ versionNumber: 2 }) }));

    await textarea.fill("# 本地修改\n\n基于旧版本。");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    const conflict = page.locator(".editor-conflict");
    await expect(conflict).toContainText("版本冲突");
    await expect(conflict).toContainText("v2");
    await expect(conflict.getByRole("button", { name: "重新加载远端" })).toBeVisible();
    await expect(conflict.getByRole("button", { name: "保留本地副本" })).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await conflict.getByRole("button", { name: "保留本地副本" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain("local-copy-");

    await conflict.getByRole("button", { name: "重新加载远端" }).click();
    await expect(textarea).toHaveValue("# 远端版本\n\n来自另一台设备。");
    await expect(page.locator(".editor-conflict")).toHaveCount(0);

    await textarea.fill("# 第三版\n\n重新加载后的保存。");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator(".editor-banner.success")).toContainText("已保存为 v3");
  } finally {
    await context.request.delete(`/api/metadata/documents/${document.id}`);
  }
});
