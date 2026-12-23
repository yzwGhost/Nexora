import type { OreId } from "./config";

export type OreRewards = Record<OreId, number>;

export type OreInventoryItem = {
  id: OreId;
  name: string;
  color: string;
  quantity: number;
  updatedAt: string | null;
};

export type MiningSessionView = {
  id: string;
  durationSeconds: number;
  startedAt: string;
  endsAt: string;
  status: "mining" | "completed";
  rewards: OreRewards | null;
  completedAt: string | null;
};

export type MiningHistoryItem = {
  id: string;
  durationSeconds: number;
  startedAt: string;
  completedAt: string;
  rewards: OreRewards;
  total: number;
};

export type GameState = {
  inventory: OreInventoryItem[];
  totalOres: number;
  ownedOreTypes: number;
  activeMining: MiningSessionView | null;
  recentMining: MiningHistoryItem[];
  completedMiningCount: number;
  serverNow: string;
};
