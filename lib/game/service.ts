import "server-only";

import { randomUUID } from "node:crypto";
import { and, count, desc, eq, gt, lte, sql } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { miningSessions, oreInventory } from "@/lib/db/schema";
import { MAX_ORE_PER_TYPE, ORE_IDS, ORE_TYPES, isMiningDuration } from "./config";
import { emptyMiningRewards, rollMiningRewards, sumRewards } from "./rewards";
import type { GameState, MiningHistoryItem, MiningSessionView, OreInventoryItem, OreRewards } from "./types";

export class MiningValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MiningValidationError";
  }
}

export class MiningConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MiningConflictError";
  }
}

function parseRewards(raw: string | null): OreRewards | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const source = parsed as Record<string, unknown>;
    const rewards = emptyMiningRewards();
    for (const oreId of ORE_IDS) {
      const value = source[oreId];
      rewards[oreId] =
        typeof value === "number" && Number.isFinite(value)
          ? Math.min(MAX_ORE_PER_TYPE, Math.max(0, Math.round(value)))
          : 0;
    }
    return rewards;
  } catch {
    return null;
  }
}

function toSessionView(row: typeof miningSessions.$inferSelect): MiningSessionView {
  return {
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    durationSeconds: row.durationSeconds,
    endsAt: row.endsAt.toISOString(),
    id: row.id,
    rewards: parseRewards(row.rewards),
    startedAt: row.startedAt.toISOString(),
    status: row.status,
  };
}

function toHistoryItem(row: typeof miningSessions.$inferSelect): MiningHistoryItem {
  const rewards = parseRewards(row.rewards) ?? emptyMiningRewards();
  return {
    completedAt: (row.completedAt ?? row.endsAt).toISOString(),
    durationSeconds: row.durationSeconds,
    id: row.id,
    rewards,
    startedAt: row.startedAt.toISOString(),
    total: sumRewards(rewards),
  };
}

function isUniqueConstraintError(error: unknown) {
  return error instanceof Error && /UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(error.message);
}

export async function settleExpiredMining(userId: string, now = new Date()) {
  const database = createDatabase();
  const expired = await database
    .select({ id: miningSessions.id })
    .from(miningSessions)
    .where(
      and(
        eq(miningSessions.userId, userId),
        eq(miningSessions.status, "mining"),
        lte(miningSessions.endsAt, now),
      ),
    )
    .limit(20);

  for (const session of expired) {
    const rewards = rollMiningRewards();
    await database.transaction(async (transaction) => {
      const updated = await transaction
        .update(miningSessions)
        .set({
          activeKey: null,
          completedAt: now,
          rewards: JSON.stringify(rewards),
          status: "completed",
        })
        .where(
          and(
            eq(miningSessions.id, session.id),
            eq(miningSessions.userId, userId),
            eq(miningSessions.status, "mining"),
          ),
        );

      if (updated.rowsAffected === 0) return;

      for (const oreId of ORE_IDS) {
        const amount = rewards[oreId];
        if (amount <= 0) continue;
        await transaction
          .insert(oreInventory)
          .values({ oreId, quantity: amount, updatedAt: now, userId })
          .onConflictDoUpdate({
            set: { quantity: sql`${oreInventory.quantity} + ${amount}`, updatedAt: now },
            target: [oreInventory.userId, oreInventory.oreId],
          });
      }
    });
  }
}

export async function getGameState(userId: string): Promise<GameState> {
  await settleExpiredMining(userId);
  const now = new Date();
  const database = createDatabase();
  const [inventoryRows, activeRows, recentRows, completedRows] = await Promise.all([
    database.select().from(oreInventory).where(eq(oreInventory.userId, userId)),
    database
      .select()
      .from(miningSessions)
      .where(
        and(
          eq(miningSessions.userId, userId),
          eq(miningSessions.status, "mining"),
          gt(miningSessions.endsAt, now),
        ),
      )
      .orderBy(desc(miningSessions.startedAt))
      .limit(1),
    database
      .select()
      .from(miningSessions)
      .where(and(eq(miningSessions.userId, userId), eq(miningSessions.status, "completed")))
      .orderBy(desc(miningSessions.completedAt))
      .limit(8),
    database
      .select({ value: count() })
      .from(miningSessions)
      .where(and(eq(miningSessions.userId, userId), eq(miningSessions.status, "completed"))),
  ]);

  const byOreId = new Map(inventoryRows.map((row) => [row.oreId, row]));
  const inventory: OreInventoryItem[] = ORE_TYPES.map((ore) => {
    const row = byOreId.get(ore.id);
    return {
      ...ore,
      quantity: row?.quantity ?? 0,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    };
  });

  return {
    activeMining: activeRows[0] ? toSessionView(activeRows[0]) : null,
    completedMiningCount: Number(completedRows[0]?.value ?? 0),
    inventory,
    ownedOreTypes: inventory.filter((item) => item.quantity > 0).length,
    recentMining: recentRows.map(toHistoryItem),
    serverNow: new Date().toISOString(),
    totalOres: inventory.reduce((total, item) => total + item.quantity, 0),
  };
}

export async function startMining(userId: string, durationSeconds: unknown): Promise<GameState> {
  if (!isMiningDuration(durationSeconds)) {
    throw new MiningValidationError("请选择有效的采矿时间。");
  }

  const database = createDatabase();
  const now = new Date();
  await settleExpiredMining(userId, now);

  const [active] = await database
    .select({ id: miningSessions.id })
    .from(miningSessions)
    .where(and(eq(miningSessions.userId, userId), eq(miningSessions.status, "mining")))
    .limit(1);
  if (active) throw new MiningConflictError("已经有一场采矿正在进行中。");

  try {
    await database.insert(miningSessions).values({
      activeKey: userId,
      createdAt: now,
      durationSeconds,
      endsAt: new Date(now.getTime() + durationSeconds * 1000),
      id: randomUUID(),
      rewards: null,
      startedAt: now,
      status: "mining",
      userId,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new MiningConflictError("已经有一场采矿正在进行中。");
    }
    throw error;
  }

  return getGameState(userId);
}
