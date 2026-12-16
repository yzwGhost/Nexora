import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents } from "@/lib/db/schema";
import type { OverviewData } from "@/lib/overview/types";

const OVERVIEW_CACHE_TTL_MS = 30_000;

type OverviewCacheEntry = { data: OverviewData; expiresAt: number };
const overviewCache = new Map<string, OverviewCacheEntry>();

export function invalidateOverviewCache(userId: string) {
  overviewCache.delete(userId);
}

export function invalidateAllOverviewCaches() {
  overviewCache.clear();
}

async function loadOverviewData(userId: string): Promise<OverviewData> {
  const database = createDatabase();
  const nowMs = Date.now();
  const activeDocumentScope = and(eq(documents.userId, userId), isNull(documents.deletedAt));

  const [countRow, recentDocumentRows, activityRows] = await Promise.all([
    database.get<{ active_sessions: number; markdown_documents: number; total_documents: number }>(sql`
      select
        (select count(*) from sessions where user_id = ${userId} and expires_at > ${nowMs}) as active_sessions,
        (select count(*) from documents where user_id = ${userId} and deleted_at is null and kind = 'markdown') as markdown_documents,
        (select count(*) from documents where user_id = ${userId} and deleted_at is null) as total_documents
    `),
    database
      .select({ id: documents.id, kind: documents.kind, name: documents.name, updatedAt: documents.updatedAt })
      .from(documents)
      .where(activeDocumentScope)
      .orderBy(desc(documents.updatedAt))
      .limit(5),
    database
      .select({
        createdAt: documentVersions.createdAt,
        documentId: documents.id,
        documentName: documents.name,
        id: documentVersions.id,
        versionNumber: documentVersions.versionNumber,
      })
      .from(documentVersions)
      .innerJoin(documents, eq(documentVersions.documentId, documents.id))
      .where(activeDocumentScope)
      .orderBy(desc(documentVersions.createdAt))
      .limit(6),
  ]);

  const recentDocuments = recentDocumentRows.map((document) => ({
    id: document.id,
    kind: document.kind,
    name: document.name,
    updatedAt: document.updatedAt.toISOString(),
  }));

  return {
    activities: activityRows.map((activity) => ({
      createdAt: activity.createdAt.toISOString(),
      documentId: activity.documentId,
      documentName: activity.documentName,
      id: activity.id,
      versionNumber: activity.versionNumber,
    })),
    activeSessions: Number(countRow?.active_sessions ?? 0),
    lastSyncedAt: recentDocuments[0]?.updatedAt ?? null,
    markdownDocuments: Number(countRow?.markdown_documents ?? 0),
    recentDocuments,
    totalDocuments: Number(countRow?.total_documents ?? 0),
  };
}

export async function getOverviewData(userId: string): Promise<OverviewData> {
  const cached = overviewCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const data = await loadOverviewData(userId);
  overviewCache.set(userId, { data, expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS });
  return data;
}
