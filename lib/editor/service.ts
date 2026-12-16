import "server-only";

import { createHash } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents, markdownSearch, storageCleanupQueue } from "@/lib/db/schema";
import { buildObjectKey, createUploadCredentialForKey, getStoredObjectBytes, KodoObjectValidationError, MAX_UPLOAD_BYTES } from "@/lib/kodo/client";
import { getBreadcrumbs } from "@/lib/metadata/service";
import { invalidateOverviewCache } from "@/lib/overview/service";

export class EditorNotFoundError extends Error {}
export class EditorForbiddenError extends Error {}
export class EditorValidationError extends Error {}

export type EditorConflictRemote = {
  versionId: string | null;
  versionNumber: number;
  updatedAt: string;
  versionCreatedAt: string | null;
};

export class EditorConflictError extends Error {
  constructor(public readonly remote: EditorConflictRemote) {
    super("版本冲突");
    this.name = "EditorConflictError";
  }
}

type DocumentRow = typeof documents.$inferSelect;
type VersionRow = typeof documentVersions.$inferSelect;

async function getReadableMarkdownDocument(userId: string, documentId: string) {
  const [document] = await createDatabase().select().from(documents).where(eq(documents.id, documentId)).limit(1);
  if (!document) throw new EditorNotFoundError("文档不存在。");
  if (document.userId !== userId || document.deletedAt) throw new EditorForbiddenError("无权访问该文档。");
  if (document.kind !== "markdown") throw new EditorValidationError("仅支持编辑 Markdown 文档。");
  return document;
}

async function getCurrentVersion(document: DocumentRow) {
  if (!document.currentVersionId) return null;
  const [version] = await createDatabase().select().from(documentVersions).where(and(eq(documentVersions.id, document.currentVersionId), eq(documentVersions.documentId, document.id))).limit(1);
  return version ?? null;
}

function conflictRemote(document: DocumentRow, version: VersionRow | null): EditorConflictRemote {
  return {
    updatedAt: document.updatedAt.toISOString(),
    versionCreatedAt: version ? version.createdAt.toISOString() : null,
    versionId: version?.id ?? null,
    versionNumber: version?.versionNumber ?? 0,
  };
}

export function markdownToPlainText(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/[*_~]/g, "")
    .replace(/^\s*[-+*]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function uploadMarkdownObject(credential: { key: string; token: string; uploadUrl: string }, content: string, fileName: string) {
  const form = new FormData();
  form.append("token", credential.token);
  form.append("key", credential.key);
  form.append("file", new Blob([content], { type: "text/markdown" }), fileName);
  let response: Response;
  try {
    response = await fetch(credential.uploadUrl, { body: form, cache: "no-store", method: "POST" });
  } catch {
    throw new KodoObjectValidationError();
  }
  if (!response.ok) throw new KodoObjectValidationError();
  const payload = await response.json().catch(() => null) as { key?: string } | null;
  if (!payload || (payload.key && payload.key !== credential.key)) throw new KodoObjectValidationError();
}

async function recordPendingCleanup(userId: string, storageKey: string, reason: string) {
  try {
    await createDatabase().insert(storageCleanupQueue).values({ createdAt: new Date(), id: crypto.randomUUID(), reason, storageKey, userId }).onConflictDoNothing();
  } catch {
    console.error("Failed to record pending Kodo object cleanup.", { reason, storageKey });
  }
}

export async function getEditorState(userId: string, documentId: string) {
  const document = await getReadableMarkdownDocument(userId, documentId);
  const version = await getCurrentVersion(document);
  let content = "";
  if (version) {
    const bytes = await getStoredObjectBytes(version.storageKey, version.sizeBytes);
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new KodoObjectValidationError();
    }
  }
  let breadcrumbs: Array<{ id: string; name: string }> = [];
  if (document.folderId) {
    try { breadcrumbs = await getBreadcrumbs(userId, document.folderId); } catch { breadcrumbs = []; }
  }
  return {
    breadcrumbs,
    content,
    document: { id: document.id, name: document.name, sizeBytes: document.sizeBytes, updatedAt: document.updatedAt.toISOString() },
    version: version ? { createdAt: version.createdAt.toISOString(), id: version.id, versionNumber: version.versionNumber } : null,
  };
}

export async function saveMarkdownDocument(userId: string, documentId: string, input: { content?: unknown; expectedVersionNumber?: unknown }) {
  if (typeof input.content !== "string") throw new EditorValidationError("文档内容无效。");
  if (typeof input.expectedVersionNumber !== "number" || !Number.isSafeInteger(input.expectedVersionNumber) || input.expectedVersionNumber < 0) throw new EditorValidationError("版本信息无效。");
  const contentBytes = Buffer.byteLength(input.content, "utf8");
  if (contentBytes > MAX_UPLOAD_BYTES) throw new EditorValidationError("Markdown 内容超过 20 MB 限制。");

  const document = await getReadableMarkdownDocument(userId, documentId);
  const currentVersion = await getCurrentVersion(document);
  const currentVersionNumber = currentVersion?.versionNumber ?? 0;
  if (currentVersionNumber !== input.expectedVersionNumber) throw new EditorConflictError(conflictRemote(document, currentVersion));

  const nextVersionNumber = currentVersionNumber + 1;
  const versionId = crypto.randomUUID();
  const storageKey = buildObjectKey(userId, documentId, nextVersionNumber, "text/markdown");
  const credential = createUploadCredentialForKey({ key: storageKey, mimeType: "text/markdown", sizeBytes: contentBytes });
  await uploadMarkdownObject(credential, input.content, document.name);

  const database = createDatabase();
  const now = new Date();
  const contentHash = createHash("sha256").update(input.content, "utf8").digest("hex");
  const plainText = markdownToPlainText(input.content);

  try {
    await database.transaction(async (transaction) => {
      const [freshDocument] = await transaction.select().from(documents).where(and(eq(documents.id, documentId), eq(documents.userId, userId), isNull(documents.deletedAt))).limit(1);
      if (!freshDocument) throw new EditorNotFoundError("文档不存在。");
      const [freshCurrent] = freshDocument.currentVersionId ? await transaction.select().from(documentVersions).where(and(eq(documentVersions.id, freshDocument.currentVersionId), eq(documentVersions.documentId, documentId))).limit(1) : [];
      if ((freshCurrent?.versionNumber ?? 0) !== currentVersionNumber) throw new EditorConflictError(conflictRemote(freshDocument, freshCurrent ?? null));
      await transaction.insert(documentVersions).values({ contentHash, createdAt: now, documentId, id: versionId, sizeBytes: contentBytes, storageKey, versionNumber: nextVersionNumber });
      await transaction.update(documents).set({ currentVersionId: versionId, sizeBytes: contentBytes, updatedAt: now }).where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
      await transaction.insert(markdownSearch).values({ documentId, plainText, updatedAt: now }).onConflictDoUpdate({ set: { plainText, updatedAt: now }, target: markdownSearch.documentId });
    });
  } catch (error) {
    await recordPendingCleanup(userId, storageKey, error instanceof EditorConflictError ? "version-conflict" : "transaction-failed");
    throw error;
  }

  invalidateOverviewCache(userId);
  return {
    document: { id: document.id, name: document.name, sizeBytes: contentBytes, updatedAt: now.toISOString() },
    version: { createdAt: now.toISOString(), id: versionId, versionNumber: nextVersionNumber },
  };
}
