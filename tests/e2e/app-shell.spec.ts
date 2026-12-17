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

  test("maintains the approved desktop top bar and compact content margins", async ({ page }) => {
    await page.goto("/");

    const topbar = page.locator(".topbar");
    await expect(topbar).toHaveCSS("height", "72px");
    const topbarBox = await topbar.boundingBox();
    const contentBox = await page.locator(".workspace-content").boundingBox();

    expect(topbarBox?.x).toBe(0);
    expect(topbarBox?.width).toBe(1440);
    expect(contentBox?.x).toBeGreaterThanOrEqual(340);
    expect(contentBox?.x).toBeLessThanOrEqual(360);
  });

  test("keeps navigation focus visible and exposes all static shell routes", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");

    await expect(page.getByRole("link", { name: "Nexora 首页" })).toBeFocused();
    await expect(page.getByRole("link", { name: "Nexora 首页" })).toHaveCSS("outline-style", "solid");

    for (const route of ["/files", "/editor", "/preview"]) {
      await page.goto(route);
      await expect(page.locator(".workspace-view--flush")).toHaveCount(1);
      await expect(page.locator(".workspace-view--flush")).toHaveCSS("min-height", "828px");
    }
  });

  test("shows real storage usage in the account menu after removing placeholder controls", async ({ context, page }) => {
    await page.goto("/");

    const topbar = page.locator(".topbar");
    await expect(topbar.getByRole("button", { name: "新建", exact: true })).toHaveCount(0);
    await expect(topbar.getByText("⌘ K")).toHaveCount(0);

    const usageResponse = await context.request.get("/api/storage/usage");
    expect(usageResponse.status()).toBe(200);
    const usage = (await usageResponse.json()) as { budgetBytes: number; usedBytes: number };
    expect(usage.usedBytes).toBeGreaterThanOrEqual(0);
    expect(usage.budgetBytes).toBeGreaterThan(0);

    await page.getByRole("button", { name: "打开账户菜单" }).click();
    const menu = page.getByRole("menu");
    await expect(menu.getByText("存储空间")).toBeVisible();
    await expect(menu.getByRole("progressbar", { name: "存储空间用量" })).toBeVisible();
    await expect(menu).toContainText(/\d+(?:\.\d+)? (?:B|KB|MB|GB|TB) \/ \d+(?:\.\d+)? (?:GB|TB)/);
    await expect(menu).toContainText(/已用 [\d.]+%/);
    await expect(menu).not.toContainText("将在连接数据后显示");
    await expect(menu).not.toContainText("尚无存储用量数据");
  });
});
