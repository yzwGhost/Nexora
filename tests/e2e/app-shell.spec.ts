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
    await expect(topbar).toHaveCSS("height", "56px");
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
      await expect(page.locator(".workspace-view--flush")).toHaveCSS("min-height", "844px");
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

  test("shows the cursor aura only over the visible background and lets it drift with the pointer", async ({ page }) => {
    await page.goto("/");

    const background = page.locator(".ambient-background");
    await expect(background).toHaveCount(1);
    await expect(background).toHaveAttribute("aria-hidden", "true");
    await expect(background).toHaveAttribute("data-pointer", "on");
    await expect(background).toHaveCSS("pointer-events", "none");
    await expect(page.locator(".ambient-aurora")).toHaveCount(4);
    await expect(page.locator(".ambient-aurora-1")).toHaveCSS("animation-name", "ambient-drift-1");

    const aura = page.locator(".ambient-aura");
    const trail = page.locator(".ambient-aura-trail");
    const auraCenter = async () => aura.evaluate((element) => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
      return [Math.round(matrix.m41), Math.round(matrix.m42)];
    });

    await expect(aura).toHaveCSS("opacity", "0");
    await expect(background).not.toHaveAttribute("data-aura", "on");

    await page.mouse.move(1200, 500);
    await expect(background).toHaveAttribute("data-aura", "on");
    await expect(aura).toHaveCSS("opacity", "1");
    await expect(trail).toHaveCSS("opacity", "1");
    await expect.poll(auraCenter, { timeout: 5_000 }).toEqual([1200, 500]);

    // Moving within the background produces a springy chase, not an instant teleport.
    await page.mouse.move(1240, 540);
    await expect.poll(auraCenter, { timeout: 5_000 }).toEqual([1240, 540]);

    // Cards and controls are foreground surfaces: moving over them hides the aura.
    await page.mouse.move(500, 150);
    await expect(background).not.toHaveAttribute("data-aura", "on");
    await expect(aura).toHaveCSS("opacity", "0");
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator(".ambient-ripple")).toHaveCount(0);

    // The transparent gap inside the content column still counts as page background.
    await page.mouse.move(500, 600);
    await expect(background).toHaveAttribute("data-aura", "on");
    await expect(aura).toHaveCSS("opacity", "1");
    await expect.poll(auraCenter, { timeout: 5_000 }).toEqual([500, 600]);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator(".ambient-ripple")).toHaveCount(2);
    await expect(page.locator(".ambient-ripple")).toHaveCount(0, { timeout: 3_000 });
  });

  test("keeps the ambient layer static and hides the cursor aura for reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expect(page.locator(".ambient-aurora")).toHaveCount(4);
    await expect(page.locator(".ambient-aurora-1")).toHaveCSS("animation-name", "none");
    await expect(page.locator(".ambient-aura")).toHaveCSS("display", "none");
    await expect(page.locator(".ambient-background")).not.toHaveAttribute("data-pointer", "on");
  });
});
