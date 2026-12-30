import { expect, test } from "@playwright/test";
import { createClient } from "@libsql/client";
import { config } from "dotenv";
import { createHmac } from "node:crypto";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
const canVerifyLogin = Boolean(initialPassword && process.env.NEXTAUTH_SECRET);
const canVerifyExpiry = Boolean(canVerifyLogin && process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);

test.use({ screenshot: "off", trace: "off" });

test("redirects anonymous visitors and rejects anonymous session API access", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);

  const response = await page.goto("/api/auth/session");
  expect(response?.status()).toBe(401);
});

test("does not reveal whether a username exists when login fails", async ({ page }) => {
  test.skip(!canVerifyLogin, "Local authentication secrets are required for login verification.");

  await page.goto("/login");
  await page.getByLabel("用户名").fill("not-the-admin");
  await page.getByLabel("密码").fill("not-the-password");
  await page.getByRole("button", { name: "登录" }).click();

  await expect(page.getByRole("button", { name: "登录" })).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator(".login-error")).toHaveText("用户名或密码错误");
});

test("creates an HttpOnly session after valid login and invalidates it at logout", async ({ page, context }) => {
  test.skip(!canVerifyLogin, "Local authentication secrets are required for live login verification.");

  const loginResponse = await context.request.post("/api/auth/login", {
    data: { password: initialPassword, username: "ghost666" },
  });
  expect(loginResponse.status()).toBe(200);

  const sessionCookie = (await context.cookies()).find((cookie) => cookie.name === "nexora_session");
  expect(sessionCookie?.httpOnly).toBe(true);
  expect(sessionCookie?.sameSite).toBe("Lax");
  expect(sessionCookie?.secure).toBe(false);

  const sessionResponse = await context.request.get("/api/auth/session");
  expect(sessionResponse.status()).toBe(200);
  await expect(sessionResponse.json()).resolves.toEqual({ user: expect.objectContaining({ username: "ghost666" }) });

  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "ghost666" })).toBeVisible();
  await page.getByRole("button", { name: "更多操作" }).hover();
  await page.getByRole("button", { name: "退出登录" }).click();
  void 0;
  await expect(page).toHaveURL(/\/login$/);

  const expiredSessionResponse = await page.goto("/api/auth/session");
  expect(expiredSessionResponse?.status()).toBe(401);
});

test("rejects an expired database session", async ({ context }) => {
  test.skip(!canVerifyExpiry, "Local database and authentication settings are required for expiry verification.");

  const loginResponse = await context.request.post("/api/auth/login", {
    data: { password: initialPassword, username: "ghost666" },
  });
  expect(loginResponse.status()).toBe(200);

  const sessionToken = (await context.cookies()).find((cookie) => cookie.name === "nexora_session")?.value;
  expect(sessionToken).toBeTruthy();
  const sessionId = createHmac("sha256", process.env.NEXTAUTH_SECRET!).update(sessionToken!).digest("base64url");
  const client = createClient({ authToken: process.env.TURSO_AUTH_TOKEN!, url: process.env.TURSO_DATABASE_URL! });

  try {
    await client.execute({
      args: [Date.now() - 1_000, sessionId],
      sql: "UPDATE sessions SET expires_at = ? WHERE id = ?",
    });
  } finally {
    await client.close();
  }

  const expiredSessionResponse = await context.request.get("/api/auth/session");
  expect(expiredSessionResponse.status()).toBe(401);
});
