export const ORE_IDS = ["iron", "copper", "silver", "gold", "obsidian", "diamond", "quartz"] as const;
export type OreId = (typeof ORE_IDS)[number];

export const MAX_ORE_PER_TYPE = 10;

export type OreDefinition = {
  id: OreId;
  name: string;
  color: string;
};

export const ORE_TYPES: readonly OreDefinition[] = [
  { id: "iron", name: "铁", color: "#A7ADB8" },
  { id: "copper", name: "铜", color: "#D98A5F" },
  { id: "silver", name: "银", color: "#C7D2E0" },
  { id: "gold", name: "金", color: "#F5C451" },
  { id: "obsidian", name: "黑曜石", color: "#9A86C8" },
  { id: "diamond", name: "钻石", color: "#67D9F0" },
  { id: "quartz", name: "石英", color: "#E8D8F0" },
];

export const ORE_BY_ID = Object.fromEntries(ORE_TYPES.map((ore) => [ore.id, ore])) as Record<OreId, OreDefinition>;

export const MINING_DURATIONS = [
  { seconds: 30, label: "30 秒", hint: "试采" },
  { seconds: 60, label: "1 分钟", hint: "轻量开采" },
  { seconds: 300, label: "5 分钟", hint: "稳定矿脉" },
  { seconds: 900, label: "15 分钟", hint: "深层矿脉" },
  { seconds: 1800, label: "30 分钟", hint: "富集矿脉" },
  { seconds: 3600, label: "1 小时", hint: "超级矿脉" },
] as const;

export type MiningDurationSeconds = (typeof MINING_DURATIONS)[number]["seconds"];

export function isMiningDuration(value: unknown): value is MiningDurationSeconds {
  return typeof value === "number" && MINING_DURATIONS.some((option) => option.seconds === value);
}
