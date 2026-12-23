import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("defines the approved Nexora dark design tokens and overview layout", async () => {
  const css = await readSource("app/globals.css");

  for (const token of [
    "--primary: #FAB283",
    "--background: #0A0A0A",
    "--surface: #141414",
    "--text-primary: #EEEEEE",
    "--border-focus: #FAB283",
    "--error: #E06C75",
  ]) {
    assert.match(css, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }

  assert.match(css, /color-scheme:\s*dark/);
  assert.doesNotMatch(css, /prefers-color-scheme:\s*light/);
  assert.match(css, /\.overview-layout\s*\{[^}]*grid-template-columns:\s*260px minmax\(0, 1fr\)/);
  assert.match(css, /\.overview-main\s*\{[^}]*flex-direction:\s*column/);
});

test("renders the game navigation and removes legacy workspace tabs", async () => {
  const shell = await readSource("components/workspace/workspace-shell.tsx");
  const css = await readSource("app/globals.css");

  assert.match(shell, /nexora-logo-dark\.svg/);
  assert.match(shell, /aria-label="主导航"/);
  assert.match(shell, /label: "主页"/);
  assert.match(shell, /label: "仓库"/);
  assert.match(shell, /label: "家园"/);
  assert.match(shell, /href: "\/warehouse"/);
  assert.match(shell, /href: "\/homestead"/);
  for (const legacy of ["概览", "文件", "图片库", "回收站", "/files", "/images", "/trash"]) {
    assert.doesNotMatch(shell, new RegExp(legacy.replace("/", "\\/")));
  }
  assert.doesNotMatch(shell, /<header className="topbar">/);
  assert.match(css, /\.float-nav\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /\.float-nav\s*\{[^}]*top:\s*16px/);
  assert.match(css, /\.float-nav\s*\{[^}]*left:\s*20px/);
  assert.match(css, /:focus-visible[\s\S]*outline:\s*2px solid var\(--border-focus\)/);
});

test("uses an accessible loader that unmounts without a fixed delay", async () => {
  const shell = await readSource("components/workspace/workspace-shell.tsx");

  assert.match(shell, /role="status"/);
  assert.match(shell, /aria-live="polite"/);
  assert.match(shell, /nexora-loader\.svg/);
  assert.match(shell, /正在打开个人游戏空间/);
  assert.match(shell, /window\.addEventListener\("load"/);
  assert.match(shell, /setIsLoading\(false\)/);
  assert.doesNotMatch(shell, /setTimeout\(/);
});

test("serves the game routes through protected workspace pages", async () => {
  const layout = await readSource("app/(workspace)/layout.tsx");
  const home = await readSource("app/(workspace)/page.tsx");
  const warehouse = await readSource("app/(workspace)/warehouse/page.tsx");
  const homestead = await readSource("app/(workspace)/homestead/page.tsx");
  const login = await readSource("app/login/page.tsx");
  const shell = await readSource("components/workspace/workspace-shell.tsx");

  assert.match(layout, /requireCurrentUserCached/);
  assert.match(layout, /WorkspaceShell/);
  assert.match(home, /HomeView/);
  assert.match(home, /getGameState/);
  assert.match(warehouse, /WarehouseView/);
  assert.match(homestead, /HomesteadView/);
  assert.match(login, /登录个人游戏空间/);
  assert.match(shell, /usePathname/);
  assert.match(shell, /prefetch=\{true\}/);
});
