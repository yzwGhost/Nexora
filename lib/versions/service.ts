import "server-only";

import { createHash } from "node:crypto";

import { and, desc, eq, isNull } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents, markdownSearch, storageCleanupQueue } from "@/lib/db/schema";
import { markdownToPlainText } from "@/lib/editor/service";
import { buildObjectKey, createUploadCredentialForKey, getStoredObjectBytes, KodoObjectValidationError } from "@/lib/kodo/client";
import { invalidateOverviewCache } from "@/lib/overview/service";

export class VersionNotFoundError extends Error {}
export class VersionForbiddenError extends Error {}
export class VersionValidationError extends Error {}
export class VersionConflictError extends Error {}

async function getReadableDocument(userId: string, documentId: string) {
  const [document] = await createDatabase().select().from(documents).where(eq(documents.id, documentId)).limit(1);
  if (!document) throw new VersionNotFoundError("文档不存在。");
  if (document.userId !== userId || document.deletedAt) throw new VersionForbiddenError("无权访问该文档。");
  return document;
}

export async function listDocumentVersions(userId: string, documentId: string) {
  const document = await getReadableDocument(userId, documentId);
  const versions = await createDatabase().select().from(documentVersions).where(eq(documentVersions.documentId, documentId)).orderBy(desc(documentVersions.versionNumber));
  return {
    currentVersionId: document.currentVersionId,
    versions: versions.map((version) => ({
      contentHash: version.contentHash,
      createdAt: version.createdAt.toISOString(),
      id: version.id,
      isCurrent: version.id === document.currentVersionId,
      sizeBytes: version.sizeBytes,
      versionNumber: version.versionNumber,
    })),
  };
}

async function uploadStoredObject(credential: { key: string; token: string; uploadUrl: string }, bytes: Uint8Array, mimeType: string, fileName: string) {
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const form = new FormData();
  form.append("token", credential.token);
  form.append("key", credential.key);
  form.append("file", new Blob([arrayBuffer], { type: mimeType }), fileName);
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

export async function restoreDocumentVersion(userId: string, documentId: string, versionId: string) {
  const document = await getReadableDocument(userId, documentId);
  const database = createDatabase();
  const [sourceVersion] = await database.select().from(documentVersions).where(and(eq(documentVersions.id, versionId), eq(documentVersions.documentId, documentId))).limit(1);
  if (!sourceVersion) throw new VersionNotFoundError("历史版本不存在。");
  if (sourceVersion.id === document.currentVersionId) throw new VersionValidationError("该版本已是当前版本。");

  const [latestVersion] = await database.select().from(documentVersions).where(eq(documentVersions.documentId, documentId)).orderBy(desc(documentVersions.versionNumber)).limit(1);
  const currentVersionNumber = latestVersion?.versionNumber ?? 0;
  const nextVersionNumber = currentVersionNumber + 1;
  const bytes = await getStoredObjectBytes(sourceVersion.storageKey, sourceVersion.sizeBytes);
  const newVersionId = crypto.randomUUID();
  const storageKey = buildObjectKey(userId, documentId, nextVersionNumber, document.mimeType);
  const credential = createUploadCredentialForKey({ key: storageKey, mimeType: document.mimeType, sizeBytes: bytes.byteLength });
  await uploadStoredObject(credential, bytes, document.mimeType, document.name);

  const now = new Date();
  const contentHash = createHash("sha256").update(bytes).digest("hex");
  let plainText: string | null = null;
  if (document.kind === "markdown") {
    try {
      plainText = markdownToPlainText(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      throw new KodoObjectValidationError();
    }
  }

  try {
    await database.transaction(async (transaction) => {
      const [freshDocument] = await transaction.select().from(documents).where(and(eq(documents.id, documentId), eq(documents.userId, userId), isNull(documents.deletedAt))).limit(1);
      if (!freshDocument) throw new VersionNotFoundError("文档不存在。");
      const [freshLatest] = await transaction.select().from(documentVersions).where(eq(documentVersions.documentId, documentId)).orderBy(desc(documentVersions.versionNumber)).limit(1);
      if ((freshLatest?.versionNumber ?? 0) !== currentVersionNumber) throw new VersionConflictError("文档已更新，请重试恢复该版本。");
      await transaction.insert(documentVersions).values({ contentHash, createdAt: now, documentId, id: newVersionId, sizeBytes: bytes.byteLength, storageKey, versionNumber: nextVersionNumber });
      await transaction.update(documents).set({ currentVersionId: newVersionId, sizeBytes: bytes.byteLength, updatedAt: now }).where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
      if (plainText !== null) {
        await transaction.insert(markdownSearch).values({ documentId, plainText, updatedAt: now }).onConflictDoUpdate({ set: { plainText, updatedAt: now }, target: markdownSearch.documentId });
      }
    });
  } catch (error) {
    await recordPendingCleanup(userId, storageKey, error instanceof VersionConflictError ? "restore-version-conflict" : "restore-version-transaction-failed");
    throw error;
  }

  invalidateOverviewCache(userId);
  return {
    document: { id: document.id, name: document.name, sizeBytes: bytes.byteLength, updatedAt: now.toISOString() },
    version: { createdAt: now.toISOString(), id: newVersionId, versionNumber: nextVersionNumber },
  };
}
