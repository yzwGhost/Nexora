import { expect, test, type APIRequestContext } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
const canVerifyDelivery = Boolean(initialPassword && process.env.NEXTAUTH_SECRET && process.env.QINIU_ACCESS_KEY && process.env.QINIU_SECRET_KEY && process.env.QINIU_BUCKET && process.env.QINIU_ZONE && process.env.QINIU_UPLOAD_HOST);

test.use({ screenshot: "off", trace: "off" });

function makePdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>",
    "<< /Length 30 >>\nstream\n0 0 1 rg\n20 20 160 160 re f\nendstream",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "binary");
}

async function uploadDocument(request: APIRequestContext, name: string, mimeType: string, bytes: Buffer) {
  const intentResponse = await request.post("/api/uploads", { data: { mimeType, name, parentId: null, sizeBytes: bytes.length } });
  expect(intentResponse.status()).toBe(201);
  const intent = await intentResponse.json() as { intentId: string; credential: { key: string; token: string; uploadUrl: string } };
  const form = new FormData();
  form.append("token", intent.credential.token);
  form.append("key", intent.credential.key);
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  form.append("file", new Blob([arrayBuffer], { type: mimeType }), name);
  const stored = await fetch(intent.credential.uploadUrl, { method: "POST", body: form });
  expect(stored.status).toBe(200);
  const completion = await request.post("/api/uploads/complete", { data: { intentId: intent.intentId, key: intent.credential.key, sizeBytes: bytes.length } });
  expect(completion.status()).toBe(201);
  return (await completion.json()).document as { id: string; name: string };
}

async function purgeDocument(request: APIRequestContext, documentId: string) {
  await request.delete(`/api/metadata/documents/${documentId}`);
  await request.delete(`/api/trash/document/${documentId}`);
}

test("two independent sessions sync upload, preview, download, edit, and conflict rejection", async ({ browser }) => {
  test.setTimeout(180_000);
  test.skip(!canVerifyDelivery, "Local authentication and storage configuration is required for dual-session delivery verification.");
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const documents: Array<{ id: string }> = [];
  try {
    expect((await contextA.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } })).status()).toBe(200);
    expect((await contextB.request.post("/api/auth/login", { data: { password: initialPassword, username: "ghost666" } })).status()).toBe(200);

    const stamp = Date.now();
    const keyword = `双机同步${stamp}`;
    const markdown = await uploadDocument(contextA.request, `delivery-${stamp}.md`, "text/markdown", Buffer.from(`# 电脑 A 上传\n\n${keyword}`, "utf8"));
    const image = await uploadDocument(contextA.request, `delivery-${stamp}.png`, "image/png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3jgQAAAABJRU5ErkJggg==", "base64"));
    const pdf = await uploadDocument(contextA.request, `delivery-${stamp}.pdf`, "application/pdf", makePdf());
    documents.push(markdown, image, pdf);

    const contents = await contextB.request.get("/api/metadata/folders?contents=1");
    expect(contents.status()).toBe(200);
    await expect(contents.json()).resolves.toEqual(expect.objectContaining({ documents: expect.arrayContaining([expect.objectContaining({ id: markdown.id }), expect.objectContaining({ id: image.id }), expect.objectContaining({ id: pdf.id })]) }));

    const pageB = await contextB.newPage();
    await pageB.goto(`/preview?documentId=${markdown.id}`);
    await expect(pageB.locator(".preview-markdown h1")).toContainText("电脑 A 上传");

    for (const file of [image, pdf]) {
      const preview = await contextB.request.get(`/api/documents/${file.id}/preview`);
      expect(preview.status()).toBe(200);
      const previewBody = await preview.json() as { type: string; url?: string };
      expect(previewBody.type).toBe("url");
      expect(typeof previewBody.url).toBe("string");
      const direct = await fetch(previewBody.url!);
      expect(direct.status).toBe(200);
      const download = await contextB.request.get(`/api/documents/${file.id}/download`);
      expect(download.status()).toBe(200);
      expect(download.headers()["content-disposition"]).toContain("attachment");
    }

    const savedByB = await contextB.request.post(`/api/documents/${markdown.id}/save`, { data: { content: `# 电脑 B 编辑\n\n${keyword} 已更新。`, expectedVersionNumber: 1 } });
    expect(savedByB.status()).toBe(200);
    await expect(savedByB.json()).resolves.toEqual(expect.objectContaining({ version: expect.objectContaining({ versionNumber: 2 }) }));

    const seenByA = await contextA.request.get(`/api/documents/${markdown.id}/edit`);
    expect(seenByA.status()).toBe(200);
    await expect(seenByA.json()).resolves.toEqual(expect.objectContaining({ content: expect.stringContaining("电脑 B 编辑"), version: expect.objectContaining({ versionNumber: 2 }) }));

    const staleSaveByA = await contextA.request.post(`/api/documents/${markdown.id}/save`, { data: { content: "# 电脑 A 基于旧版本保存", expectedVersionNumber: 1 } });
    expect(staleSaveByA.status()).toBe(409);
    const conflict = await staleSaveByA.json() as { remote: { versionNumber: number; updatedAt: string } };
    expect(conflict.remote.versionNumber).toBe(2);
    expect(Number.isNaN(Date.parse(conflict.remote.updatedAt))).toBe(false);

    const afterConflict = await contextA.request.get(`/api/documents/${markdown.id}/edit`);
    await expect(afterConflict.json()).resolves.toEqual(expect.objectContaining({ content: expect.stringContaining("电脑 B 编辑") }));
    await pageB.close();
  } finally {
    for (const document of documents) await purgeDocument(contextA.request, document.id);
    await contextA.close();
    await contextB.close();
  }
});
