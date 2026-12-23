import { randomInt } from "node:crypto";

import { MAX_ORE_PER_TYPE, ORE_IDS } from "./config";
import type { OreRewards } from "./types";

export function emptyMiningRewards(): OreRewards {
  const rewards = {} as OreRewards;
  for (const oreId of ORE_IDS) rewards[oreId] = 0;
  return rewards;
}

export function rollMiningRewards(): OreRewards {
  const rewards = {} as OreRewards;
  for (const oreId of ORE_IDS) {
    rewards[oreId] = randomInt(0, MAX_ORE_PER_TYPE + 1);
  }
  return rewards;
}

export function sumRewards(rewards: OreRewards): number {
  let total = 0;
  for (const oreId of ORE_IDS) total += rewards[oreId] ?? 0;
  return total;
}
