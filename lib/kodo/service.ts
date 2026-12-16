import "server-only";

import { and, desc, eq, isNull } from "drizzle-orm";
import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents } from "@/lib/db/schema";
import { createPrivateDownloadUrl, createUploadCredential, getStoredObjectBytes, KodoObjectValidationError } from "@/lib/kodo/client";
import { getBreadcrumbs } from "@/lib/metadata/service";

export class StorageNotFoundError extends Error {}
export class StorageForbiddenError extends Error {}

async function getOwnedDocument(userId: string, documentId: string) {
  const [document] = await createDatabase().select().from(documents).where(and(eq(documents.id, documentId), eq(documents.userId, userId), isNull(documents.deletedAt))).limit(1);
  if (!document) throw new StorageNotFoundError("Document not found.");
  return document;
}

async function getReadableDocument(userId: string, documentId: string) {
  const [document] = await createDatabase().select().from(documents).where(eq(documents.id, documentId)).limit(1);
  if (!document) throw new StorageNotFoundError("Document not found.");
  if (document.userId !== userId || document.deletedAt) throw new StorageForbiddenError("Document access denied.");
  return document;
}

async function getDocumentVersion(document: typeof documents.$inferSelect, versionId?: string) {
  const targetVersionId = versionId ?? document.currentVersionId;
  if (!targetVersionId) throw new StorageNotFoundError("Document has no stored version.");
  const [version] = await createDatabase().select().from(documentVersions).where(and(eq(documentVersions.id, targetVersionId), eq(documentVersions.documentId, document.id))).limit(1);
  if (!version) throw new StorageNotFoundError("Document version not found.");
  return version;
}

export async function createDocumentUploadCredential(userId: string, documentId: string) {
  const document = await getOwnedDocument(userId, documentId);
  const [latestVersion] = await createDatabase().select({ versionNumber: documentVersions.versionNumber }).from(documentVersions).where(eq(documentVersions.documentId, documentId)).orderBy(desc(documentVersions.versionNumber)).limit(1);
  return createUploadCredential({ documentId, mimeType: document.mimeType, userId, versionNumber: (latestVersion?.versionNumber ?? 0) + 1 });
}

export async function createDocumentReadUrl(userId: string, documentId: string, versionId?: string) {
  const document = await getReadableDocument(userId, documentId);
  const version = await getDocumentVersion(document, versionId);
  const signed = await createPrivateDownloadUrl(version.storageKey);
  return { ...signed, documentId: document.id, versionId: version.id, versionNumber: version.versionNumber };
}

export type DocumentPreview = {
  document: { id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; updatedAt: string };
  version: { id: string; versionNumber: number; sizeBytes: number; createdAt: string };
  breadcrumbs: Array<{ id: string; name: string }>;
} & (
  | { type: "markdown"; content: string }
  | { type: "url"; url: string; expiresAt: string }
);

export async function getDocumentPreview(userId: string, documentId: string, versionId?: string): Promise<DocumentPreview> {
  const document = await getReadableDocument(userId, documentId);
  const version = await getDocumentVersion(document, versionId);
  let breadcrumbs: Array<{ id: string; name: string }> = [];
  if (document.folderId) {
    try { breadcrumbs = await getBreadcrumbs(userId, document.folderId); } catch { breadcrumbs = []; }
  }
  const metadata = {
    breadcrumbs,
    document: { id: document.id, kind: document.kind, mimeType: document.mimeType, name: document.name, sizeBytes: document.sizeBytes, updatedAt: document.updatedAt.toISOString() },
    version: { createdAt: version.createdAt.toISOString(), id: version.id, sizeBytes: version.sizeBytes, versionNumber: version.versionNumber },
  };
  if (document.kind === "markdown") {
    const bytes = await getStoredObjectBytes(version.storageKey, version.sizeBytes);
    let content: string;
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new KodoObjectValidationError();
    }
    return { ...metadata, content, type: "markdown" };
  }
  const signed = await createPrivateDownloadUrl(version.storageKey);
  return { ...metadata, expiresAt: signed.expiresAt, type: "url", url: signed.url };
}

export async function createDocumentDownload(userId: string, documentId: string, versionId?: string) {
  const document = await getReadableDocument(userId, documentId);
  const version = await getDocumentVersion(document, versionId);
  const { url } = await createPrivateDownloadUrl(version.storageKey);
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store" });
  } catch {
    throw new KodoObjectValidationError();
  }
  if (!response.ok || !response.body) throw new KodoObjectValidationError();
  return { body: response.body, contentLength: response.headers.get("content-length"), document };
}
