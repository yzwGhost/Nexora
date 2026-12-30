import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("authorizes previews and downloads against document ownership without version selection", async () => {
  const service = await readSource("lib/kodo/service.ts");
  const previewRoute = await readSource("app/api/documents/[documentId]/preview/route.ts");
  const downloadRoute = await readSource("app/api/documents/[documentId]/download/route.ts");
  const readUrlRoute = await readSource("app/api/storage/read-url/route.ts");

  assert.match(service, /eq\(documents\.userId, userId\)/);
  assert.match(service, /document\.userId !== userId/);
  assert.match(service, /eq\(documentVersions\.documentId, document\.id\)/);
  assert.doesNotMatch(service, /versionId/);
  assert.match(service, /getStoredObjectBytes\(version\.storageKey, version\.sizeBytes\)/);
  assert.match(service, /createPrivateDownloadUrl\(version\.storageKey\)/);
  assert.match(service, /new TextDecoder\("utf-8", \{ fatal: true \}\)/);

  for (const source of [previewRoute, downloadRoute, readUrlRoute]) {
    assert.match(source, /requireRouteUser/);
    assert.doesNotMatch(source, /versionId/);
    assert.match(source, /401/);
  }
  assert.match(previewRoute, /StorageForbiddenError/);
  assert.match(previewRoute, /403/);
  assert.match(previewRoute, /private, no-store/);
  assert.match(downloadRoute, /private, no-store/);
  assert.match(downloadRoute, /Content-Disposition/);
  assert.match(downloadRoute, /filename\*=UTF-8''/);
  assert.match(readUrlRoute, /createDocumentReadUrl\(user\.id, documentId\)/);
});

test("renders the preview in a dialog with original-color images, PDF.js pages, and token-styled Markdown", async () => {
  const view = await readSource("components/workspace/document-view.tsx");
  const pdf = await readSource("components/workspace/pdf-preview.tsx");
  const css = await readSource("app/globals.css");
  const filesView = await readSource("components/workspace/files-view.tsx");

  assert.match(view, /export function DocumentView/);
  assert.match(view, /<img /);
  assert.match(view, /className="preview-image"/);
  assert.match(view, /MarkdownContent/);
  const markdown = await readSource("components/workspace/markdown-content.tsx");
  assert.match(markdown, /ReactMarkdown/);
  assert.match(markdown, /rehypeHighlight/);
  assert.match(markdown, /remarkGfm/);
  assert.match(view, /expiresAt/);
  assert.match(view, /window\.setTimeout\(refresh/);
  assert.match(view, /下载/);
  assert.doesNotMatch(view, /版本历史|版本恢复|versions\//);
  assert.doesNotMatch(view, /localStorage|sessionStorage/);
  assert.doesNotMatch(view, /invert\(/);

  assert.match(pdf, /pdfjs-dist/);
  assert.match(pdf, /GlobalWorkerOptions\.workerSrc/);
  assert.match(pdf, /getDocument/);
  assert.match(pdf, /page\.render/);

  assert.match(css, /\.preview-image[\s\S]*filter:\s*none/);
  assert.doesNotMatch(css, /filter:\s*invert/);
  assert.match(css, /\.preview-markdown \.hljs-keyword[\s\S]*var\(--md-syntax-keyword\)/);
  assert.match(css, /\.preview-markdown \.hljs-string[\s\S]*var\(--md-syntax-string\)/);
  assert.match(css, /\.preview-markdown \.hljs-function[\s\S]*var\(--md-syntax-function\)|\.preview-markdown \.hljs-title[\s\S]*var\(--md-syntax-function\)/);
  assert.match(css, /--md-paper: #FFFDFA/);
  assert.match(css, /--md-paper: #141312/);
  assert.match(css, /\.pdf-page[\s\S]*background:/);
  assert.match(filesView, /\/files\/\$\{encodeURIComponent\(/);
  assert.doesNotMatch(filesView, /<PreviewDialog/);
  assert.doesNotMatch(filesView, /\/preview\?documentId=/);
});
