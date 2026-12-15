import "server-only";

import { and, desc, eq, isNull } from "drizzle-orm";
import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents } from "@/lib/db/schema";
import { createPrivateDownloadUrl, createUploadCredential } from "@/lib/kodo/client";

export class StorageNotFoundError extends Error {}

async function getOwnedDocument(userId: string, documentId: string) {
  const [document] = await createDatabase().select().from(documents).where(and(eq(documents.id, documentId), eq(documents.userId, userId), isNull(documents.deletedAt))).limit(1);
  if (!document) throw new StorageNotFoundError("Document not found.");
  return document;
}

export async function createDocumentUploadCredential(userId: string, documentId: string) {
  const document = await getOwnedDocument(userId, documentId);
  const [latestVersion] = await createDatabase().select({ versionNumber: documentVersions.versionNumber }).from(documentVersions).where(eq(documentVersions.documentId, documentId)).orderBy(desc(documentVersions.versionNumber)).limit(1);
  return createUploadCredential({ documentId, mimeType: document.mimeType, userId, versionNumber: (latestVersion?.versionNumber ?? 0) + 1 });
}

export async function createDocumentReadUrl(userId: string, documentId: string) {
  const document = await getOwnedDocument(userId, documentId);
  if (!document.currentVersionId) throw new StorageNotFoundError("Document has no stored version.");
  const [version] = await createDatabase().select({ storageKey: documentVersions.storageKey }).from(documentVersions).where(and(eq(documentVersions.documentId, documentId), eq(documentVersions.id, document.currentVersionId))).limit(1);
  if (!version) throw new StorageNotFoundError("Document version not found.");
  return createPrivateDownloadUrl(version.storageKey);
}
