import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("defines the approved Nexora dark design tokens", async () => {
  const css = await readSource("app/globals.css");

  for (const token of [
    "--primary: #FAB283",
    "--background: #0A0A0A",
    "--surface: #141414",
    "--text-primary: #EEEEEE",
    "--border-focus: #FAB283",
    "--file-markdown: #9D7CD8",
    "--syntax-keyword: #9D7CD8",
  ]) {
    assert.match(css, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }

  assert.match(css, /color-scheme:\s*dark/);
  assert.doesNotMatch(css, /prefers-color-scheme:\s*light/);
});

test("renders the approved brand navigation and keyboard-visible focus treatment", async () => {
  const shell = await readSource("components/workspace/workspace-shell.tsx");
  const css = await readSource("app/globals.css");

  assert.match(shell, /nexora-logo-dark\.svg/);
  assert.match(shell, /aria-label="主导航"/);
  assert.match(shell, /概览/);
  assert.match(shell, /文件/);
  assert.match(shell, /图片库/);
  assert.match(shell, /href: "\/images"/);
  assert.doesNotMatch(shell, /label: "编辑器"/);
  assert.doesNotMatch(shell, /label: "预览"/);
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
  assert.match(shell, /window\.addEventListener\("load"/);
  assert.match(shell, /setIsLoading\(false\)/);
  assert.doesNotMatch(shell, /setTimeout\(/);
});

test("keeps the files, editor, and preview screens flush below the top bar", async () => {
  const css = await readSource("app/globals.css");
  const filesPage = await readSource("app/(workspace)/files/page.tsx");
  const editorPage = await readSource("app/(workspace)/editor/page.tsx");
  const documentView = await readSource("components/workspace/document-view.tsx");
  const workspaceLayout = await readSource("app/(workspace)/layout.tsx");
  const shell = await readSource("components/workspace/workspace-shell.tsx");

  assert.match(css, /\.workspace-content\s*\{[^}]*padding:\s*0 350px/);
  assert.match(css, /\.workspace-shell\.is-flush \.workspace-content\s*\{[^}]*padding-top:\s*78px/);
  assert.match(css, /\.workspace-view--flush\s*\{[^}]*min-height:\s*calc\(100vh - 78px\)/);
  assert.match(filesPage, /FilesView/);
  assert.match(editorPage, /DocumentView/);
  assert.match(editorPage, /initialMode="edit"/);
  assert.match(documentView, /DocumentView/);
  assert.match(workspaceLayout, /requireCurrentUser/);
  assert.match(workspaceLayout, /WorkspaceShell/);
  assert.match(shell, /usePathname/);
  assert.match(shell, /prefetch=\{true\}/);
});

test("removes the non-functional create button and keyboard shortcut hint", async () => {
  const shell = await readSource("components/workspace/workspace-shell.tsx");

  assert.doesNotMatch(shell, /⌘\s*K/);
  assert.doesNotMatch(shell, /新建/);
  assert.doesNotMatch(shell, /<kbd/);
});

test("shows real storage usage in the account menu without placeholder data", async () => {
  const shell = await readSource("components/workspace/workspace-shell.tsx");
  const overviewView = await readSource("components/workspace/overview-view.tsx");
  const summary = await readSource("components/workspace/storage-usage-summary.tsx");
  const route = await readSource("app/api/storage/usage/route.ts");
  const service = await readSource("lib/usage/service.ts");

  assert.match(overviewView, /<StorageUsageSummary\s*\/>/);
  assert.doesNotMatch(shell, /<StorageUsageSummary/);
  assert.doesNotMatch(shell, /将在连接数据后显示|尚无存储用量数据/);
  assert.match(summary, /fetch\("\/api\/storage\/usage"/);
  assert.match(summary, /正在读取用量/);
  assert.match(summary, /用量暂不可用/);
  assert.match(summary, /含回收站/);
  assert.match(route, /requireRouteUser/);
  assert.match(route, /getStorageUsage\(user\.id\)/);
  assert.match(route, /Cache-Control/);
  assert.match(route, /no-store/);
  assert.match(service, /documentVersions\.sizeBytes/);
  assert.match(service, /eq\(documents\.userId, userId\)/);
  assert.match(service, /9_000_000_000/);
});
