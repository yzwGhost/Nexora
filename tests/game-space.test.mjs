import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("defines the seven ore types, 0-10 reward range, and selectable mining durations", async () => {
  const config = await readSource("lib/game/config.ts");
  const rewards = await readSource("lib/game/rewards.ts");

  for (const ore of ["铁", "铜", "银", "金", "黑曜石", "钻石", "石英"]) {
    assert.match(config, new RegExp(ore));
  }
  assert.match(config, /MAX_ORE_PER_TYPE = 10/);
  assert.match(config, /seconds: 30/);
  assert.match(config, /seconds: 3600/);
  assert.match(rewards, /randomInt\(0, MAX_ORE_PER_TYPE \+ 1\)/);
  assert.match(rewards, /for \(const oreId of ORE_IDS\)/);
});

test("mining service settles expired sessions transactionally and stores rewards once", async () => {
  const service = await readSource("lib/game/service.ts");
  const route = await readSource("app/api/game/mining/route.ts");

  assert.match(service, /import "server-only"/);
  assert.match(service, /export async function startMining/);
  assert.match(service, /export async function getGameState/);
  assert.match(service, /export async function settleExpiredMining/);
  assert.match(service, /eq\(miningSessions\.status, "mining"\)/);
  assert.match(service, /lte\(miningSessions\.endsAt, now\)/);
  assert.match(service, /updated\.rowsAffected === 0/);
  assert.match(service, /database\.transaction\(async \(transaction\)/);
  assert.match(service, /onConflictDoUpdate/);
  assert.match(service, /oreInventory\.quantity\} \+ \$\{amount\}/);
  assert.match(service, /randomUUID\(\)/);
  assert.match(service, /isMiningDuration\(durationSeconds\)/);
  assert.match(service, /MiningConflictError/);

  assert.match(route, /requireRouteUser/);
  assert.match(route, /getGameState\(user\.id\)/);
  assert.match(route, /startMining\(user\.id, durationSeconds\)/);
  assert.match(route, /Cache-Control/);
  assert.match(route, /no-store/);
  assert.match(route, /durationSeconds/);
});

test("home view uses the overview layout and exposes mining, planting, and hunting", async () => {
  const home = await readSource("components/workspace/home-view.tsx");
  const sidebar = await readSource("components/game/game-sidebar.tsx");
  const page = await readSource("app/(workspace)/page.tsx");

  assert.match(home, /className="overview-page"/);
  assert.match(home, /className="overview-layout"/);
  assert.match(home, /className="overview-main"/);
  assert.match(sidebar, /className="overview-sidebar"/);
  assert.match(page, /<HomeView initialState=\{state\} \/>/);
  for (const feature of ["采矿", "种植", "狩猎"]) {
    assert.match(home, new RegExp(feature));
  }
  assert.match(home, /MINING_DURATIONS/);
  assert.match(home, /setIsMiningDialogOpen\(true\)/);
  assert.match(home, /fetch\("\/api\/game\/mining"/);
  assert.match(home, /method: "POST"/);
  assert.match(home, /role="timer"/);
  assert.match(home, /采矿完成/);
  assert.match(home, /自动存入仓库/);
  assert.match(home, /DialogTitle>开始采矿/);
});

test("warehouse lists every ore with an icon and quantity", async () => {
  const warehouse = await readSource("components/workspace/warehouse-view.tsx");
  const oreIcon = await readSource("components/game/ore-icon.tsx");
  const page = await readSource("app/(workspace)/warehouse/page.tsx");

  assert.match(oreIcon, /case "iron"/);
  assert.match(oreIcon, /case "copper"/);
  assert.match(oreIcon, /case "silver"/);
  assert.match(oreIcon, /case "gold"/);
  assert.match(oreIcon, /case "obsidian"/);
  assert.match(oreIcon, /case "diamond"/);
  assert.match(oreIcon, /case "quartz"/);
  assert.match(warehouse, /<ul aria-label="矿石库存列表"/);
  assert.match(warehouse, /<OreIcon oreId=\{item\.id\} size="md" \/>/);
  assert.match(warehouse, /item\.quantity/);
  assert.match(page, /<WarehouseView state=\{state\} \/>/);
});

test("legacy workspace features and routes are deleted", () => {
  const removed = [
    "app/(workspace)/files/page.tsx",
    "app/(workspace)/images/page.tsx",
    "app/(workspace)/editor/page.tsx",
    "app/(workspace)/trash/page.tsx",
    "app/api/documents/[documentId]/download/route.ts",
    "app/api/images/route.ts",
    "app/api/metadata/tree/route.ts",
    "app/api/search/route.ts",
    "app/api/storage/usage/route.ts",
    "app/api/trash/route.ts",
    "app/api/uploads/route.ts",
    "components/workspace/files-view.tsx",
    "components/workspace/images-view.tsx",
    "components/workspace/document-view.tsx",
    "components/workspace/trash-view.tsx",
    "components/workspace/overview-view.tsx",
    "lib/editor/service.ts",
    "lib/images/service.ts",
    "lib/kodo/client.ts",
    "lib/metadata/service.ts",
    "lib/overview/service.ts",
    "lib/search/service.ts",
    "lib/uploads/service.ts",
    "lib/usage/service.ts",
  ];
  for (const relativePath of removed) {
    assert.ok(!existsSync(path.join(root, relativePath)), `${relativePath} should be removed`);
  }
});
