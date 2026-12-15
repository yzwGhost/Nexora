import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("uses opaque, HMAC-protected sessions and bcrypt password hashes", async () => {
  const password = await readSource("lib/auth/password.ts");
  const session = await readSource("lib/auth/session.ts");
  const config = await readSource("lib/auth/config.ts");
  const packageJson = await readSource("package.json");

  assert.match(packageJson, /\"bcryptjs\"/);
  assert.match(password, /bcrypt/);
  assert.match(password, /hash\(/);
  assert.match(password, /compare\(/);
  assert.match(session, /randomBytes\(32\)/);
  assert.match(session, /createHmac\("sha256"/);
  assert.match(config, /httpOnly:\s*true/);
  assert.match(config, /sameSite:\s*"lax"/);
  assert.match(config, /secure:\s*process\.env\.NODE_ENV\s*===\s*"production"/);
});

test("bootstraps only the configured ghost666 administrator without exposing secrets", async () => {
  const bootstrap = await readSource("lib/auth/bootstrap.ts");
  const authConfig = await readSource("lib/auth/config.ts");

  assert.match(bootstrap, /INITIAL_ADMIN_PASSWORD/);
  assert.match(bootstrap, /INITIAL_ADMIN_USERNAME/);
  assert.match(authConfig, /ADMIN_USERNAME = "ghost666"/);
  assert.match(bootstrap, /count\(\)/);
  assert.match(bootstrap, /onConflictDoNothing/);
  assert.doesNotMatch(bootstrap, /console\.(log|error).*INITIAL_ADMIN_PASSWORD/);
  assert.match(authConfig, /NEXTAUTH_SECRET/);
});

test("provides a login/logout flow and protects workspace pages and authenticated API access", async () => {
  const loginRoute = await readSource("app/api/auth/login/route.ts");
  const logoutRoute = await readSource("app/api/auth/logout/route.ts");
  const sessionRoute = await readSource("app/api/auth/session/route.ts");
  const loginPage = await readSource("app/login/page.tsx");
  const overview = await readSource("app/page.tsx");
  const files = await readSource("app/files/page.tsx");
  const editor = await readSource("app/editor/page.tsx");
  const preview = await readSource("app/preview/page.tsx");

  assert.match(loginRoute, /authenticateAndCreateSession/);
  assert.match(loginRoute, /用户名或密码错误/);
  assert.match(logoutRoute, /deleteSessionByToken/);
  assert.match(sessionRoute, /requireRouteUser/);
  for (const source of [overview, files, editor, preview]) {
    assert.match(source, /requireCurrentUser/);
  }
  assert.match(loginPage, /getCurrentUser/);
  assert.match(loginPage, /LoginForm/);
});
