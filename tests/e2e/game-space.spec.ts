import { expect, test } from "@playwright/test";
import { createClient } from "@libsql/client";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
const databaseUrl = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
const canLogin = Boolean(initialPassword);
const canVerifyMining = Boolean(canLogin && databaseUrl && authToken);

test.use({ screenshot: "off", trace: "off" });

test.describe("Nexora game space", () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!canLogin, "Local authentication secrets are required for game UI verification.");
    const response = await context.request.post("/api/auth/login", {
      data: { password: initialPassword, username: "ghost666" },
    });
    expect(response.status()).toBe(200);
  });

  test("shows game navigation, mining dialog, warehouse list, and homestead placeholder", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "主导航" });
    await expect(nav.getByRole("link", { name: "主页" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "仓库" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "家园" })).toBeVisible();
    await expect(page.locator(".overview-layout")).toBeVisible();
    await expect(page.locator(".overview-sidebar")).toBeVisible();
    await expect(page.locator(".overview-main")).toBeVisible();

    await expect(page.getByRole("button", { name: /^采矿：/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^种植：/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^狩猎：/ })).toBeVisible();

    const miningCard = page.getByRole("button", { name: /^采矿：/ });
    const plantingCard = page.getByRole("button", { name: /^种植：/ });
    if ((await page.getByText("采矿进行中").count()) === 0) {
      await miningCard.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("heading", { name: "开始采矿" })).toBeVisible();
      await expect(dialog.getByRole("button", { name: /30 秒/ })).toBeVisible();
      await expect(dialog.getByRole("button", { name: /1 小时/ })).toBeVisible();
      await dialog.getByRole("button", { name: "取消" }).click();
    }

    await plantingCard.click();
    const comingSoon = page.getByRole("dialog");
    await expect(comingSoon.getByRole("heading", { name: "种植即将开放" })).toBeVisible();
    await comingSoon.getByRole("button", { name: "知道了" }).click();

    await nav.getByRole("link", { name: "仓库" }).click();
    await expect(page).toHaveURL(/\/warehouse$/);
    await expect(page.getByRole("heading", { name: "矿石仓库" })).toBeVisible();
    const list = page.getByRole("list", { name: "矿石库存列表" });
    await expect(list.getByRole("listitem")).toHaveCount(7);
    for (const ore of ["铁", "铜", "银", "金", "黑曜石", "钻石", "石英"]) {
      await expect(list.getByText(ore, { exact: true })).toBeVisible();
    }

    await nav.getByRole("link", { name: "家园" }).click();
    await expect(page).toHaveURL(/\/homestead$/);
    await expect(page.getByRole("heading", { name: "家园正在筹备中" })).toBeVisible();
  });

  test("settles mining at expiry, adds rewards to warehouse, and cleans up test data", async ({ context, page }) => {
    test.skip(!canVerifyMining, "Local database and authentication settings are required for mining settlement verification.");

    const database = createClient({ authToken: authToken!, url: databaseUrl! });
    let userId = "";
    let inventorySnapshot: Array<{ ore_id: string; quantity: number; updated_at: number }> = [];
    let inventoryCaptured = false;
    let sessionId = "";
    try {
      const sessionResponse = await context.request.get("/api/auth/session");
      expect(sessionResponse.status()).toBe(200);
      const sessionPayload = (await sessionResponse.json()) as { user: { id: string } };
      userId = sessionPayload.user.id;

      const activeRows = await database.execute({ args: [userId], sql: "select id from mining_sessions where user_id = ? and status = 'mining' limit 1" });
      test.skip(activeRows.rows.length > 0, "An active mining session is already running for this account.");

      const inventoryRows = await database.execute({ args: [userId], sql: "select ore_id, quantity, updated_at from ore_inventory where user_id = ?" });
      inventorySnapshot = inventoryRows.rows.map((row) => ({ ore_id: String(row.ore_id), quantity: Number(row.quantity), updated_at: Number(row.updated_at) }));
      inventoryCaptured = true;

      const startResponse = await context.request.post("/api/game/mining", { data: { durationSeconds: 30 } });
      expect(startResponse.status()).toBe(200);
      const startPayload = (await startResponse.json()) as { state: { activeMining: { id: string } | null } };
      sessionId = startPayload.state.activeMining?.id ?? "";
      expect(sessionId).not.toBe("");

      await database.execute({ args: [Date.now() - 1000, sessionId], sql: "update mining_sessions set ends_at = ? where id = ?" });
      const settleResponse = await context.request.get("/api/game/mining");
      expect(settleResponse.status()).toBe(200);
      const settlePayload = (await settleResponse.json()) as {
        state: { activeMining: unknown; recentMining: Array<{ id: string; total: number; rewards: Record<string, number> }>; inventory: Array<{ id: string; quantity: number }>; totalOres: number };
      };
      expect(settlePayload.state.activeMining).toBeNull();
      const result = settlePayload.state.recentMining.find((item) => item.id === sessionId);
      expect(result).toBeTruthy();
      let rewardTotal = 0;
      for (const ore of ["iron", "copper", "silver", "gold", "obsidian", "diamond", "quartz"]) {
        expect(result!.rewards[ore]).toBeGreaterThanOrEqual(0);
        expect(result!.rewards[ore]).toBeLessThanOrEqual(10);
        rewardTotal += result!.rewards[ore];
      }
      expect(result!.total).toBe(rewardTotal);
      expect(settlePayload.state.totalOres).toBe(inventorySnapshot.reduce((total, row) => total + row.quantity, 0) + rewardTotal);

      await page.goto("/warehouse");
      const list = page.getByRole("list", { name: "矿石库存列表" });
      await expect(list.getByRole("listitem")).toHaveCount(7);
      await expect(page.getByText(`共 ${settlePayload.state.totalOres} 个矿石`)).toBeVisible();
    } finally {
      if (sessionId) {
        await database.execute({ args: [sessionId], sql: "delete from mining_sessions where id = ?" });
      }
      if (userId && inventoryCaptured) {
        await database.execute({ args: [userId], sql: "delete from ore_inventory where user_id = ?" });
        for (const row of inventorySnapshot) {
          await database.execute({
            args: [userId, row.ore_id, row.quantity, row.updated_at],
            sql: "insert into ore_inventory (user_id, ore_id, quantity, updated_at) values (?, ?, ?, ?)",
          });
        }
      }
      await database.close();
    }
  });
});
