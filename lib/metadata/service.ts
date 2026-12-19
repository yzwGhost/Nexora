import "server-only";

import { and, desc, eq, inArray, isNotNull, isNull, lt, ne } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentKinds, documentVersions, documents, folders, storageCleanupQueue, type DocumentLibrary } from "@/lib/db/schema";
import { invalidateOverviewCache } from "@/lib/overview/service";

export class MetadataConflictError extends Error {}
export class MetadataNotFoundError extends Error {}
export class InvalidFolderMoveError extends Error {}

type FolderInput = { name: string; parentId?: string | null };
type DocumentInput = FolderInput & { kind: (typeof documentKinds)[number]; mimeType?: string; sizeBytes?: number };

const activeFolderScope = (userId: string) => and(eq(folders.userId, userId), isNull(folders.deletedAt));
const activeDocumentScope = (userId: string, library: DocumentLibrary = "files") => and(eq(documents.userId, userId), eq(documents.library, library), isNull(documents.deletedAt));

function normaliseName(name: string) {
  const value = name.trim();
  if (!value || value.length > 255 || /[\\/\u0000]/.test(value)) {
    throw new MetadataConflictError("文件名无效。");
  }
  return value;
}

async function getActiveFolder(userId: string, folderId: string) {
  const [folder] = await createDatabase().select().from(folders).where(and(activeFolderScope(userId), eq(folders.id, folderId))).limit(1);
  if (!folder) throw new MetadataNotFoundError("文件夹不存在。");
  return folder;
}

export async function assertParentIsAvailable(userId: string, parentId: string | null | undefined) {
  if (parentId) await getActiveFolder(userId, parentId);
}

export async function assertNameIsAvailable(userId: string, name: string, parentId: string | null | undefined, excludeId?: string, library: DocumentLibrary = "files") {
  const database = createDatabase();
  const parentFilter = parentId ? eq(folders.parentId, parentId) : isNull(folders.parentId);
  const documentParentFilter = parentId ? eq(documents.folderId, parentId) : isNull(documents.folderId);
  const [documentMatch] = await database.select({ id: documents.id }).from(documents).where(and(activeDocumentScope(userId, library), documentParentFilter, eq(documents.name, name), excludeId ? ne(documents.id, excludeId) : undefined)).limit(1);
  const [sameFolderName] = library === "files" ? await database.select({ id: folders.id }).from(folders).where(and(activeFolderScope(userId), parentFilter, eq(folders.name, name), excludeId ? ne(folders.id, excludeId) : undefined)).limit(1) : [undefined];
  if (documentMatch || sameFolderName) throw new MetadataConflictError("同一文件夹内名称必须唯一。");
}

export async function isFolderDescendant(userId: string, folderId: string, destinationFolderId: string) {
  let currentId: string | null = destinationFolderId;
  while (currentId) {
    if (folderId === destinationFolderId || currentId === folderId) return true;
    const current = await getActiveFolder(userId, currentId);
    currentId = current.parentId;
  }
  return false;
}

export async function createFolder(userId: string, input: FolderInput) {
  const name = normaliseName(input.name);
  const parentId = input.parentId ?? null;
  await assertParentIsAvailable(userId, parentId);
  await assertNameIsAvailable(userId, name, parentId);
  const now = new Date();
  const folder = { id: crypto.randomUUID(), userId, parentId, name, createdAt: now, updatedAt: now };
  await createDatabase().insert(folders).values(folder);
  invalidateOverviewCache(userId);
  return folder;
}

export async function createDocument(userId: string, input: DocumentInput) {
  const name = normaliseName(input.name);
  const folderId = input.parentId ?? null;
  if (!documentKinds.includes(input.kind)) throw new MetadataConflictError("不支持的文档类型。");
  await assertParentIsAvailable(userId, folderId);
  await assertNameIsAvailable(userId, name, folderId);
  const now = new Date();
  const document = { id: crypto.randomUUID(), userId, folderId, name, kind: input.kind, mimeType: input.mimeType ?? "text/markdown", sizeBytes: input.sizeBytes ?? 0, createdAt: now, updatedAt: now };
  await createDatabase().insert(documents).values(document);
  invalidateOverviewCache(userId);
  return document;
}

export async function renameFolder(userId: string, folderId: string, name: string) {
  const folder = await getActiveFolder(userId, folderId);
  const nextName = normaliseName(name);
  await assertNameIsAvailable(userId, nextName, folder.parentId, folderId);
  await createDatabase().update(folders).set({ name: nextName, updatedAt: new Date() }).where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
  invalidateOverviewCache(userId);
}

export async function renameDocument(userId: string, documentId: string, name: string) {
  const [document] = await createDatabase().select().from(documents).where(and(activeDocumentScope(userId), eq(documents.id, documentId))).limit(1);
  if (!document) throw new MetadataNotFoundError("文档不存在。");
  const nextName = normaliseName(name);
  await assertNameIsAvailable(userId, nextName, document.folderId, documentId);
  await createDatabase().update(documents).set({ name: nextName, updatedAt: new Date() }).where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
  invalidateOverviewCache(userId);
}

export async function moveFolder(userId: string, folderId: string, destinationFolderId: string | null) {
  const folder = await getActiveFolder(userId, folderId);
  if (destinationFolderId && await isFolderDescendant(userId, folderId, destinationFolderId)) throw new InvalidFolderMoveError("不能将文件夹移入自身或子文件夹。");
  await assertParentIsAvailable(userId, destinationFolderId);
  await assertNameIsAvailable(userId, folder.name, destinationFolderId, folderId);
  await createDatabase().update(folders).set({ parentId: destinationFolderId, updatedAt: new Date() }).where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
  invalidateOverviewCache(userId);
}

export async function moveDocument(userId: string, documentId: string, destinationFolderId: string | null) {
  const [document] = await createDatabase().select().from(documents).where(and(activeDocumentScope(userId), eq(documents.id, documentId))).limit(1);
  if (!document) throw new MetadataNotFoundError("文档不存在。");
  await assertParentIsAvailable(userId, destinationFolderId);
  await assertNameIsAvailable(userId, document.name, destinationFolderId, documentId);
  await createDatabase().update(documents).set({ folderId: destinationFolderId, updatedAt: new Date() }).where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
  invalidateOverviewCache(userId);
}

export async function softDeleteFolder(userId: string, folderId: string) {
  await getActiveFolder(userId, folderId);
  const allFolders = await createDatabase().select().from(folders).where(activeFolderScope(userId));
  const ids = new Set([folderId]);
  for (let changed = true; changed;) {
    changed = false; for (const folder of allFolders) if (folder.parentId && ids.has(folder.parentId) && !ids.has(folder.id)) { ids.add(folder.id); changed = true; }
  }
  const now = new Date();
  await createDatabase().update(folders).set({ deletedAt: now, updatedAt: now }).where(and(eq(folders.userId, userId), inArray(folders.id, [...ids])));
  await createDatabase().update(documents).set({ deletedAt: now, updatedAt: now }).where(and(eq(documents.userId, userId), inArray(documents.folderId, [...ids])));
  invalidateOverviewCache(userId);
}

export async function softDeleteDocument(userId: string, documentId: string) {
  const result = await createDatabase().update(documents).set({ deletedAt: new Date(), updatedAt: new Date() }).where(and(eq(documents.userId, userId), isNull(documents.deletedAt), eq(documents.id, documentId)));
  if (result.rowsAffected === 0) throw new MetadataNotFoundError("文档不存在。");
  invalidateOverviewCache(userId);
}

async function buildFileTree(userId: string) {
  const database = createDatabase();
  const [allFolders, allDocuments] = await Promise.all([
    database.select().from(folders).where(activeFolderScope(userId)).orderBy(folders.name),
    database.select().from(documents).where(activeDocumentScope(userId)).orderBy(documents.name),
  ]);
  const foldersByParent = new Map<string | null, typeof allFolders>();
  for (const folder of allFolders) foldersByParent.set(folder.parentId, [...(foldersByParent.get(folder.parentId) ?? []), folder]);
  const documentsByFolder = new Map<string | null, typeof allDocuments>();
  for (const document of allDocuments) documentsByFolder.set(document.folderId, [...(documentsByFolder.get(document.folderId) ?? []), document]);
  type FolderTree = (typeof allFolders)[number] & { children: FolderTree[]; documents: typeof allDocuments };
  const build = (parentId: string | null): FolderTree[] => (foldersByParent.get(parentId) ?? []).map((folder) => ({
    ...folder,
    children: build(folder.id),
    documents: documentsByFolder.get(folder.id) ?? [],
  }));
  return { folders: build(null), rootDocuments: documentsByFolder.get(null) ?? [] };
}

export async function getFolderTree(userId: string) {
  return (await buildFileTree(userId)).folders;
}

export async function getFileTree(userId: string) {
  return buildFileTree(userId);
}

export async function getBreadcrumbs(userId: string, folderId: string | null) {
  const crumbs: Array<{ id: string; name: string }> = [];
  let currentId = folderId;
  while (currentId) { const folder = await getActiveFolder(userId, currentId); crumbs.unshift({ id: folder.id, name: folder.name }); currentId = folder.parentId; }
  return crumbs;
}


export async function getFolderContents(userId: string, folderId: string | null) {
  if (folderId) await getActiveFolder(userId, folderId);
  const folderFilter = folderId ? eq(folders.parentId, folderId) : isNull(folders.parentId);
  const documentFilter = folderId ? eq(documents.folderId, folderId) : isNull(documents.folderId);
  const database = createDatabase();
  const [childFolders, childDocuments, breadcrumbs] = await Promise.all([
    database.select().from(folders).where(and(activeFolderScope(userId), folderFilter)).orderBy(folders.name),
    database.select().from(documents).where(and(activeDocumentScope(userId), documentFilter)).orderBy(documents.name),
    getBreadcrumbs(userId, folderId),
  ]);
  return { breadcrumbs, documents: childDocuments, folders: childFolders };
}

export const TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export type TrashItem =
  | { type: "folder"; id: string; name: string; parentId: string | null; deletedAt: string; expiresAt: string }
  | { type: "document"; id: string; name: string; kind: (typeof documentKinds)[number]; mimeType: string; sizeBytes: number; folderId: string | null; deletedAt: string; expiresAt: string };

async function getDeletedDocument(userId: string, documentId: string) {
  const [document] = await createDatabase().select().from(documents).where(and(eq(documents.id, documentId), eq(documents.userId, userId), isNotNull(documents.deletedAt))).limit(1);
  if (!document) throw new MetadataNotFoundError("回收站中不存在该文档。");
  return document;
}

async function getDeletedFolder(userId: string, folderId: string) {
  const [folder] = await createDatabase().select().from(folders).where(and(eq(folders.id, folderId), eq(folders.userId, userId), isNotNull(folders.deletedAt))).limit(1);
  if (!folder) throw new MetadataNotFoundError("回收站中不存在该文件夹。");
  return folder;
}

export async function restoreDocument(userId: string, documentId: string) {
  const document = await getDeletedDocument(userId, documentId);
  let destinationFolderId = document.library === "images" ? null : document.folderId;
  if (destinationFolderId) {
    const [parent] = await createDatabase().select().from(folders).where(and(eq(folders.id, destinationFolderId), eq(folders.userId, userId), isNull(folders.deletedAt))).limit(1);
    if (!parent) destinationFolderId = null;
  }
  await assertNameIsAvailable(userId, document.name, destinationFolderId, document.id, document.library);
  const now = new Date();
  await createDatabase().update(documents).set({ deletedAt: null, folderId: destinationFolderId, updatedAt: now }).where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
  invalidateOverviewCache(userId);
  return { folderId: destinationFolderId, id: document.id, name: document.name };
}

export async function restoreFolder(userId: string, folderId: string) {
  const folder = await getDeletedFolder(userId, folderId);
  const database = createDatabase();
  let destinationParentId = folder.parentId;
  if (destinationParentId) {
    const [parent] = await database.select().from(folders).where(and(eq(folders.id, destinationParentId), eq(folders.userId, userId), isNull(folders.deletedAt))).limit(1);
    if (!parent) destinationParentId = null;
  }
  await assertNameIsAvailable(userId, folder.name, destinationParentId, folder.id);
  const allFolders = await database.select().from(folders).where(eq(folders.userId, userId));
  const subtreeIds = new Set([folder.id]);
  for (let changed = true; changed;) {
    changed = false;
    for (const candidate of allFolders) {
      if (candidate.parentId && subtreeIds.has(candidate.parentId) && !subtreeIds.has(candidate.id)) {
        subtreeIds.add(candidate.id);
        changed = true;
      }
    }
  }
  const now = new Date();
  await database.transaction(async (transaction) => {
    await transaction.update(folders).set({ deletedAt: null, updatedAt: now }).where(and(eq(folders.userId, userId), inArray(folders.id, [...subtreeIds])));
    await transaction.update(folders).set({ parentId: destinationParentId, updatedAt: now }).where(and(eq(folders.id, folder.id), eq(folders.userId, userId)));
    await transaction.update(documents).set({ deletedAt: null, updatedAt: now }).where(and(eq(documents.userId, userId), inArray(documents.folderId, [...subtreeIds]), isNotNull(documents.deletedAt)));
  });
  invalidateOverviewCache(userId);
  return { id: folder.id, name: folder.name, parentId: destinationParentId };
}

export async function permanentlyDeleteDocument(userId: string, documentId: string) {
  const document = await getDeletedDocument(userId, documentId);
  const database = createDatabase();
  const versions = await database.select({ storageKey: documentVersions.storageKey }).from(documentVersions).where(eq(documentVersions.documentId, documentId));
  await database.transaction(async (transaction) => {
    for (const version of versions) {
      await transaction.insert(storageCleanupQueue).values({ createdAt: new Date(), id: crypto.randomUUID(), reason: "permanent-delete-document", storageKey: version.storageKey, userId }).onConflictDoNothing();
    }
    await transaction.delete(documents).where(and(eq(documents.id, document.id), eq(documents.userId, userId)));
  });
  invalidateOverviewCache(userId);
  return { id: document.id, name: document.name };
}

export async function permanentlyDeleteFolder(userId: string, folderId: string) {
  const folder = await getDeletedFolder(userId, folderId);
  const database = createDatabase();
  const allFolders = await database.select().from(folders).where(eq(folders.userId, userId));
  const subtreeIds = new Set([folder.id]);
  for (let changed = true; changed;) {
    changed = false;
    for (const candidate of allFolders) {
      if (candidate.parentId && subtreeIds.has(candidate.parentId) && !subtreeIds.has(candidate.id)) {
        subtreeIds.add(candidate.id);
        changed = true;
      }
    }
  }
  const folderIds = [...subtreeIds];
  const childDocuments = await database.select({ id: documents.id }).from(documents).where(and(eq(documents.userId, userId), inArray(documents.folderId, folderIds)));
  const documentIds = childDocuments.map((document) => document.id);
  const versions = documentIds.length ? await database.select({ storageKey: documentVersions.storageKey }).from(documentVersions).where(inArray(documentVersions.documentId, documentIds)) : [];
  await database.transaction(async (transaction) => {
    for (const version of versions) {
      await transaction.insert(storageCleanupQueue).values({ createdAt: new Date(), id: crypto.randomUUID(), reason: "permanent-delete-folder", storageKey: version.storageKey, userId }).onConflictDoNothing();
    }
    if (documentIds.length) await transaction.delete(documents).where(and(eq(documents.userId, userId), inArray(documents.id, documentIds)));
    await transaction.delete(folders).where(and(eq(folders.userId, userId), inArray(folders.id, folderIds)));
  });
  invalidateOverviewCache(userId);
  return { id: folder.id, name: folder.name };
}

async function purgeExpiredTrash(userId: string) {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_MS);
  const database = createDatabase();
  const expiredFolders = await database.select({ id: folders.id }).from(folders).where(and(eq(folders.userId, userId), isNotNull(folders.deletedAt), lt(folders.deletedAt, cutoff)));
  for (const expired of expiredFolders) {
    try { await permanentlyDeleteFolder(userId, expired.id); } catch { /* already removed with a parent folder */ }
  }
  const expiredDocuments = await database.select({ id: documents.id }).from(documents).where(and(eq(documents.userId, userId), isNotNull(documents.deletedAt), lt(documents.deletedAt, cutoff)));
  for (const expired of expiredDocuments) {
    try { await permanentlyDeleteDocument(userId, expired.id); } catch { /* already removed with a parent folder */ }
  }
}

export async function getTrashItems(userId: string) {
  await purgeExpiredTrash(userId);
  const database = createDatabase();
  const [deletedFolders, deletedDocuments] = await Promise.all([
    database.select().from(folders).where(and(eq(folders.userId, userId), isNotNull(folders.deletedAt))).orderBy(desc(folders.deletedAt)),
    database.select().from(documents).where(and(eq(documents.userId, userId), isNotNull(documents.deletedAt))).orderBy(desc(documents.deletedAt)),
  ]);
  const items: TrashItem[] = [
    ...deletedFolders.map((folder): TrashItem => ({ deletedAt: folder.deletedAt!.toISOString(), expiresAt: new Date(folder.deletedAt!.getTime() + TRASH_RETENTION_MS).toISOString(), id: folder.id, name: folder.name, parentId: folder.parentId, type: "folder" })),
    ...deletedDocuments.map((document): TrashItem => ({ deletedAt: document.deletedAt!.toISOString(), expiresAt: new Date(document.deletedAt!.getTime() + TRASH_RETENTION_MS).toISOString(), folderId: document.folderId, id: document.id, kind: document.kind, mimeType: document.mimeType, name: document.name, sizeBytes: document.sizeBytes, type: "document" })),
  ].sort((left, right) => right.deletedAt.localeCompare(left.deletedAt));
  return { items, retentionDays: TRASH_RETENTION_DAYS };
}
