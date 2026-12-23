import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;

test.describe("Nexora game shell", () => {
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

  test("floats the navigation capsule at the top-left and keeps the overview layout", async ({ page }) => {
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
    await expect(page.locator(".overview-page")).toBeVisible();
    await expect(page.locator(".overview-layout")).toBeVisible();
    await expect(page.locator(".overview-sidebar")).toBeVisible();
    await expect(page.locator(".overview-main")).toBeVisible();
  });

  test("keeps navigation focus visible and highlights the active game tab", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");

    await expect(page.getByRole("link", { name: "Nexora 首页" })).toBeFocused();
    await expect(page.getByRole("link", { name: "Nexora 首页" })).toHaveCSS("outline-style", "solid");

    const routes = [
      ["/", "主页"],
      ["/warehouse", "仓库"],
      ["/homestead", "家园"],
    ] as const;
    for (const [route, label] of routes) {
      await page.goto(route);
      const nav = page.getByRole("navigation", { name: "主导航" });
      await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
      await expect(page.locator(".workspace-view")).toHaveCount(1);
    }
  });
});
