import "server-only";

import { eq, sql } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents } from "@/lib/db/schema";
import type { StorageUsage } from "@/lib/usage/types";

export const DEFAULT_STORAGE_BUDGET_BYTES = 9_000_000_000;

function resolveStorageBudgetBytes() {
  const configured = process.env.APP_STORAGE_BUDGET_BYTES?.trim();
  if (!configured) return DEFAULT_STORAGE_BUDGET_BYTES;
  const parsed = Number(configured);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_STORAGE_BUDGET_BYTES;
}

export async function getStorageUsage(userId: string): Promise<StorageUsage> {
  const [totals] = await createDatabase()
    .select({
      documentCount: sql<number>`count(distinct ${documentVersions.documentId})`.mapWith(Number),
      usedBytes: sql<number>`coalesce(sum(${documentVersions.sizeBytes}), 0)`.mapWith(Number),
      versionCount: sql<number>`count(${documentVersions.id})`.mapWith(Number),
    })
    .from(documentVersions)
    .innerJoin(documents, eq(documentVersions.documentId, documents.id))
    .where(eq(documents.userId, userId));

  const budgetBytes = resolveStorageBudgetBytes();
  const usedBytes = Math.max(0, Number(totals?.usedBytes ?? 0));

  return {
    budgetBytes,
    documentCount: Number(totals?.documentCount ?? 0),
    measuredAt: new Date().toISOString(),
    percent: budgetBytes > 0 ? Math.min(100, (usedBytes / budgetBytes) * 100) : 0,
    usedBytes,
    versionCount: Number(totals?.versionCount ?? 0),
  };
}
