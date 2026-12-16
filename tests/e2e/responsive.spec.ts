import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;

test.use({ screenshot: "off", trace: "off" });

test("keeps workspace layouts within desktop and narrow viewports", async ({ context, page }) => {
  test.skip(!initialPassword, "Local authentication secrets are required for layout verification.");
  expect((await context.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } })).status()).toBe(200);

  for (const viewport of [{ height: 900, width: 1440 }, { height: 844, width: 390 }]) {
    await page.setViewportSize(viewport);
    for (const route of ["/", "/files", "/editor", "/preview", "/trash"]) {
      await page.goto(route);
      await expect(page.locator(".topbar")).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${route} at ${viewport.width}px should not overflow horizontally`).toBeLessThanOrEqual(1);
    }
  }
});

test("keeps the login page within a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto("/login");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
