import "server-only";

import { and, eq, inArray, isNull, ne } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentKinds, documents, folders } from "@/lib/db/schema";

export class MetadataConflictError extends Error {}
export class MetadataNotFoundError extends Error {}
export class InvalidFolderMoveError extends Error {}

type FolderInput = { name: string; parentId?: string | null };
type DocumentInput = FolderInput & { kind: (typeof documentKinds)[number]; mimeType?: string; sizeBytes?: number };

const activeFolderScope = (userId: string) => and(eq(folders.userId, userId), isNull(folders.deletedAt));
const activeDocumentScope = (userId: string) => and(eq(documents.userId, userId), isNull(documents.deletedAt));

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

export async function assertNameIsAvailable(userId: string, name: string, parentId: string | null | undefined, excludeId?: string) {
  const database = createDatabase();
  const parentFilter = parentId ? eq(folders.parentId, parentId) : isNull(folders.parentId);
  const documentParentFilter = parentId ? eq(documents.folderId, parentId) : isNull(documents.folderId);
  const [documentMatch] = await database.select({ id: documents.id }).from(documents).where(and(activeDocumentScope(userId), documentParentFilter, eq(documents.name, name), excludeId ? ne(documents.id, excludeId) : undefined)).limit(1);
  const [sameFolderName] = await database.select({ id: folders.id }).from(folders).where(and(activeFolderScope(userId), parentFilter, eq(folders.name, name), excludeId ? ne(folders.id, excludeId) : undefined)).limit(1);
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
  return document;
}

export async function renameFolder(userId: string, folderId: string, name: string) {
  const folder = await getActiveFolder(userId, folderId);
  const nextName = normaliseName(name);
  await assertNameIsAvailable(userId, nextName, folder.parentId, folderId);
  await createDatabase().update(folders).set({ name: nextName, updatedAt: new Date() }).where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
}

export async function renameDocument(userId: string, documentId: string, name: string) {
  const [document] = await createDatabase().select().from(documents).where(and(activeDocumentScope(userId), eq(documents.id, documentId))).limit(1);
  if (!document) throw new MetadataNotFoundError("文档不存在。");
  const nextName = normaliseName(name);
  await assertNameIsAvailable(userId, nextName, document.folderId, documentId);
  await createDatabase().update(documents).set({ name: nextName, updatedAt: new Date() }).where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
}

export async function moveFolder(userId: string, folderId: string, destinationFolderId: string | null) {
  const folder = await getActiveFolder(userId, folderId);
  if (destinationFolderId && await isFolderDescendant(userId, folderId, destinationFolderId)) throw new InvalidFolderMoveError("不能将文件夹移入自身或子文件夹。");
  await assertParentIsAvailable(userId, destinationFolderId);
  await assertNameIsAvailable(userId, folder.name, destinationFolderId, folderId);
  await createDatabase().update(folders).set({ parentId: destinationFolderId, updatedAt: new Date() }).where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
}

export async function moveDocument(userId: string, documentId: string, destinationFolderId: string | null) {
  const [document] = await createDatabase().select().from(documents).where(and(activeDocumentScope(userId), eq(documents.id, documentId))).limit(1);
  if (!document) throw new MetadataNotFoundError("文档不存在。");
  await assertParentIsAvailable(userId, destinationFolderId);
  await assertNameIsAvailable(userId, document.name, destinationFolderId, documentId);
  await createDatabase().update(documents).set({ folderId: destinationFolderId, updatedAt: new Date() }).where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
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
}

export async function softDeleteDocument(userId: string, documentId: string) {
  const result = await createDatabase().update(documents).set({ deletedAt: new Date(), updatedAt: new Date() }).where(and(activeDocumentScope(userId), eq(documents.id, documentId)));
  if (result.rowsAffected === 0) throw new MetadataNotFoundError("文档不存在。");
}

export async function getFolderTree(userId: string) {
  const allFolders = await createDatabase().select().from(folders).where(activeFolderScope(userId)).orderBy(folders.name);
  const byParent = new Map<string | null, typeof allFolders>();
  for (const folder of allFolders) byParent.set(folder.parentId, [...(byParent.get(folder.parentId) ?? []), folder]);
  type FolderTree = (typeof allFolders)[number] & { children: FolderTree[] };
  const build = (parentId: string | null): FolderTree[] => (byParent.get(parentId) ?? []).map((folder) => ({ ...folder, children: build(folder.id) }));
  return build(null);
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
