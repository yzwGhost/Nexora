import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;

test.describe("Nexora application shell", () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!initialPassword, "Local authentication secrets are required for shell verification.");
    const response = await context.request.post("/api/auth/login", {
      data: { password: initialPassword, username: "ghost666" },
    });
    expect(response.status()).toBe(200);
  });

  test("locks the approved shell to dark mode and exposes its brand assets", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");

    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await expect(page.getByRole("link", { name: "Nexora 首页" }).getByAltText("Nexora")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);

    const favicon = await page.request.get("/favicon.svg");
    expect(favicon.status()).toBe(200);
  });

  test("floats the navigation capsule at the top-left and keeps the workspace full-bleed", async ({ page }) => {
    await page.goto("/");

    const floatNav = page.locator(".float-nav");
    await expect(floatNav).toBeVisible();
    const navBox = await floatNav.boundingBox();
    expect(navBox?.x).toBeGreaterThanOrEqual(0);
    expect(navBox?.x).toBeLessThanOrEqual(32);
    expect(navBox?.y).toBeGreaterThanOrEqual(0);
    expect(navBox?.y).toBeLessThanOrEqual(32);

    await expect(page.locator(".topbar")).toHaveCount(0);
    const contentBox = await page.locator(".workspace-content").boundingBox();
    expect(contentBox?.x).toBe(0);
    expect(contentBox?.width).toBe(1440);
  });

  test("keeps navigation focus visible and exposes all static shell routes", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");

    await expect(page.getByRole("link", { name: "Nexora 首页" })).toBeFocused();
    await expect(page.getByRole("link", { name: "Nexora 首页" })).toHaveCSS("outline-style", "solid");

    for (const route of ["/files", "/editor"]) {
      await page.goto(route);
      await expect(page.locator(".workspace-view--flush")).toHaveCount(1);
      await expect(page.locator(".workspace-view--flush")).toHaveCSS("min-height", "822px");
    }
  });

  test("shows real storage usage in the overview profile sidebar without placeholder controls", async ({ context, page }) => {
    await page.goto("/");

    const floatNav = page.locator(".float-nav");
    await expect(floatNav.getByRole("button", { name: "新建", exact: true })).toHaveCount(0);
    await expect(floatNav.getByText("⌘ K")).toHaveCount(0);

    const usageResponse = await context.request.get("/api/storage/usage");
    expect(usageResponse.status()).toBe(200);
    const usage = (await usageResponse.json()) as { budgetBytes: number; usedBytes: number };
    expect(usage.usedBytes).toBeGreaterThanOrEqual(0);
    expect(usage.budgetBytes).toBeGreaterThan(0);

    const sidebar = page.locator(".overview-sidebar");
    await expect(sidebar.getByText("存储空间")).toBeVisible();
    await expect(sidebar.getByRole("progressbar", { name: "存储空间用量" })).toBeVisible();
    await expect(sidebar).toContainText(/\d+(?:\.\d+)? (?:B|KB|MB|GB|TB) \/ \d+(?:\.\d+)? (?:GB|TB)/);
    await expect(sidebar).toContainText(/已用 [\d.]+%/);
    await expect(sidebar).not.toContainText("将在连接数据后显示");
    await expect(sidebar).not.toContainText("尚无存储用量数据");
  });
});
