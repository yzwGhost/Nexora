import "server-only";

import { and, count, desc, eq, gt, isNull } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents, sessions } from "@/lib/db/schema";
import type { OverviewData } from "@/lib/overview/types";

export async function getOverviewData(userId: string): Promise<OverviewData> {
  const database = createDatabase();
  const now = new Date();
  const activeDocumentScope = and(eq(documents.userId, userId), isNull(documents.deletedAt));

  const [sessionCountRows, markdownCountRows, totalCountRows, recentDocumentRows, activityRows] = await Promise.all([
    database
      .select({ value: count() })
      .from(sessions)
      .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, now))),
    database
      .select({ value: count() })
      .from(documents)
      .where(and(activeDocumentScope, eq(documents.kind, "markdown"))),
    database.select({ value: count() }).from(documents).where(activeDocumentScope),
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
    activeSessions: Number(sessionCountRows[0]?.value ?? 0),
    lastSyncedAt: recentDocuments[0]?.updatedAt ?? null,
    markdownDocuments: Number(markdownCountRows[0]?.value ?? 0),
    recentDocuments,
    totalDocuments: Number(totalCountRows[0]?.value ?? 0),
  };
}
