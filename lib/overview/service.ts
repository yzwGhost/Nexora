import "server-only";

import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents, folders, imageActivities } from "@/lib/db/schema";
import type { OverviewActivity, OverviewActivityDay, OverviewData } from "@/lib/overview/types";

const OVERVIEW_CACHE_TTL_MS = 30_000;

type OverviewCacheEntry = { data: OverviewData; expiresAt: number };
const overviewCache = new Map<string, OverviewCacheEntry>();

function cacheKey(userId: string, year: number) {
  return `${userId}:${year}`;
}

export function invalidateOverviewCache(userId: string) {
  for (const key of overviewCache.keys()) {
    if (key.startsWith(`${userId}:`)) overviewCache.delete(key);
  }
}

export function invalidateAllOverviewCaches() {
  overviewCache.clear();
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normaliseYear(year: number | undefined) {
  const currentYear = new Date().getFullYear();
  if (year === undefined || !Number.isInteger(year) || year < 1970 || year > currentYear) return currentYear;
  return year;
}

function buildFolderPathResolver(folderRows: Array<{ id: string; name: string; parentId: string | null }>) {
  const byId = new Map(folderRows.map((folder) => [folder.id, folder]));
  const cache = new Map<string, string | null>();

  function resolve(folderId: string | null): string | null {
    if (!folderId) return null;
    if (cache.has(folderId)) return cache.get(folderId) ?? null;
    const folder = byId.get(folderId);
    if (!folder) return null;
    const parentPath = resolve(folder.parentId);
    const path = parentPath ? `${parentPath} / ${folder.name}` : folder.name;
    cache.set(folderId, path);
    return path;
  }

  return resolve;
}

async function loadOverviewData(userId: string, requestedYear: number | undefined): Promise<OverviewData> {
  const database = createDatabase();
  const nowMs = Date.now();
  const currentYear = new Date().getFullYear();
  const activityYear = normaliseYear(requestedYear);
  const activeDocumentScope = and(eq(documents.userId, userId), eq(documents.library, "files"), isNull(documents.deletedAt));
  const activityScope = and(eq(documents.userId, userId), isNull(documents.deletedAt));
  const yearStart = new Date(activityYear, 0, 1);
  const yearEnd = new Date(activityYear + 1, 0, 1);

  const [countRow, recentDocumentRows, activityRows, imageActivityRows, folderRows, yearActivityRows, rangeRow] = await Promise.all([
    database.get<{ active_sessions: number; markdown_documents: number; total_documents: number; folder_count: number }>(sql`
      select
        (select count(*) from sessions where user_id = ${userId} and expires_at > ${nowMs}) as active_sessions,
        (select count(*) from documents where user_id = ${userId} and deleted_at is null and library = 'files' and kind = 'markdown') as markdown_documents,
        (select count(*) from documents where user_id = ${userId} and deleted_at is null and library = 'files') as total_documents,
        (select count(*) from folders where user_id = ${userId} and deleted_at is null) as folder_count
    `),
    database
      .select({ folderId: documents.folderId, id: documents.id, kind: documents.kind, name: documents.name, sizeBytes: documents.sizeBytes, updatedAt: documents.updatedAt })
      .from(documents)
      .where(activeDocumentScope)
      .orderBy(desc(documents.updatedAt))
      .limit(6),
    database
      .select({
        createdAt: documentVersions.createdAt,
        documentId: documents.id,
        documentKind: documents.kind,
        documentName: documents.name,
        id: documentVersions.id,
        versionNumber: documentVersions.versionNumber,
      })
      .from(documentVersions)
      .innerJoin(documents, eq(documentVersions.documentId, documents.id))
      .where(activityScope)
      .orderBy(desc(documentVersions.createdAt))
      .limit(30),
    database
      .select({
        action: imageActivities.action,
        createdAt: imageActivities.createdAt,
        detail: imageActivities.detail,
        documentId: imageActivities.documentId,
        documentName: imageActivities.documentName,
        id: imageActivities.id,
      })
      .from(imageActivities)
      .innerJoin(documents, eq(imageActivities.documentId, documents.id))
      .where(and(eq(imageActivities.userId, userId), eq(documents.userId, userId), isNull(documents.deletedAt)))
      .orderBy(desc(imageActivities.createdAt))
      .limit(30),
    database
      .select({ id: folders.id, name: folders.name, parentId: folders.parentId })
      .from(folders)
      .where(and(eq(folders.userId, userId), isNull(folders.deletedAt))),
    database
      .select({ createdAt: documentVersions.createdAt })
      .from(documentVersions)
      .innerJoin(documents, eq(documentVersions.documentId, documents.id))
      .where(and(activityScope, gte(documentVersions.createdAt, yearStart), lt(documentVersions.createdAt, yearEnd))),
    database.get<{ first_version_at: number | null }>(sql`
      select min(document_versions.created_at) as first_version_at
      from document_versions
      inner join documents on document_versions.document_id = documents.id
      where documents.user_id = ${userId} and documents.deleted_at is null
    `),
  ]);

  const resolveFolderPath = buildFolderPathResolver(folderRows);
  const recentDocuments = recentDocumentRows.map((document) => ({
    folderPath: resolveFolderPath(document.folderId),
    id: document.id,
    kind: document.kind,
    name: document.name,
    sizeBytes: document.sizeBytes,
    updatedAt: document.updatedAt.toISOString(),
  }));

  const activities: OverviewActivity[] = [
    ...activityRows.map((activity) => ({
      action: "update" as const,
      createdAt: activity.createdAt,
      detail: "",
      documentId: activity.documentId,
      documentKind: activity.documentKind,
      documentName: activity.documentName,
      id: activity.id,
      versionNumber: activity.versionNumber,
    })),
    ...imageActivityRows.map((activity) => ({
      action: activity.action,
      createdAt: activity.createdAt,
      detail: activity.detail,
      documentId: activity.documentId,
      documentKind: "image" as const,
      documentName: activity.documentName,
      id: activity.id,
      versionNumber: 0,
    })),
  ]
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    .slice(0, 30)
    .map((activity) => ({ ...activity, createdAt: activity.createdAt.toISOString() }));

  const dayCounts = new Map<string, number>();
  for (const row of yearActivityRows) {
    const key = toDateKey(row.createdAt);
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }
  const activityDays: OverviewActivityDay[] = [...dayCounts.entries()]
    .map(([date, count]) => ({ count, date }))
    .sort((left, right) => left.date.localeCompare(right.date));
  const activityTotal = activityDays.reduce((total, day) => total + day.count, 0);

  const firstVersionAt = Number(rangeRow?.first_version_at ?? 0);
  const firstYear = Number.isFinite(firstVersionAt) && firstVersionAt > 0 ? new Date(firstVersionAt).getFullYear() : currentYear;
  const earliestYear = Math.min(firstYear, currentYear);
  const availableYears: number[] = [];
  for (let year = currentYear; year >= earliestYear; year -= 1) availableYears.push(year);

  return {
    activities,
    activeSessions: Number(countRow?.active_sessions ?? 0),
    activityDays,
    activityTotal,
    activityYear,
    availableYears,
    folderCount: Number(countRow?.folder_count ?? 0),
    lastSyncedAt: recentDocuments[0]?.updatedAt ?? null,
    markdownDocuments: Number(countRow?.markdown_documents ?? 0),
    recentDocuments,
    totalDocuments: Number(countRow?.total_documents ?? 0),
  };
}

export async function getOverviewData(userId: string, year?: number): Promise<OverviewData> {
  const activityYear = normaliseYear(year);
  const key = cacheKey(userId, activityYear);
  const cached = overviewCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const data = await loadOverviewData(userId, activityYear);
  overviewCache.set(key, { data, expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS });
  return data;
}