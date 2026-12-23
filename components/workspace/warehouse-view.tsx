import Link from "next/link";
import { ArrowRight, Warehouse as WarehouseIcon } from "lucide-react";

import { GameSidebar } from "@/components/game/game-sidebar";
import { OreIcon } from "@/components/game/ore-icon";
import { ORE_TYPES } from "@/lib/game/config";
import { formatDateTime } from "@/lib/game/format";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";

export function WarehouseView({ state }: Readonly<{ state: GameState }>) {
  const stats = [
    { label: "矿石总数", value: state.totalOres },
    { label: "已收集矿种", value: `${state.ownedOreTypes} / ${ORE_TYPES.length}` },
    { label: "完成采矿", value: state.completedMiningCount },
  ];

  return (
    <div className="overview-page">
      <div className="overview-layout">
        <GameSidebar description="采矿获得的所有矿石都会自动存放到这里。" stats={stats} />

        <div className="overview-main">
          <section aria-labelledby="warehouse-heading">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="m-0 text-[10.5px] font-medium tracking-[0.18em] text-primary uppercase">Warehouse</p>
                <h2 className="mt-1.5 mb-0 flex items-center gap-2 text-xl font-semibold text-text-primary" id="warehouse-heading">
                  <WarehouseIcon aria-hidden="true" className="size-5 text-primary" />
                  矿石仓库
                </h2>
                <p className="mt-1.5 mb-0 text-xs text-text-secondary">
                  共 {state.totalOres} 个矿石 · 已收集 {state.ownedOreTypes} / {ORE_TYPES.length} 种
                </p>
              </div>
              <Link
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-default bg-surface px-3.5 text-xs font-medium text-text-primary transition-colors hover:border-border-strong hover:bg-surface-hover"
                href="/"
              >
                去采矿
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>

            <div className="overflow-hidden rounded-xl border border-border-default bg-surface/60">
              <ul aria-label="矿石库存列表" className="m-0 list-none p-0">
                {state.inventory.map((item, index) => (
                  <li
                    className={cn(
                      "flex items-center gap-4 px-4 py-3.5 sm:px-5",
                      index > 0 && "border-t border-border-subtle",
                      item.quantity === 0 && "opacity-60",
                    )}
                    key={item.id}
                  >
                    <OreIcon oreId={item.id} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="m-0 text-[14px] font-semibold text-text-primary">{item.name}</p>
                        {item.quantity > 0 ? (
                          <span className="rounded-full border border-border-default px-2 py-0.5 text-[10px] text-text-muted">已入库</span>
                        ) : (
                          <span className="rounded-full border border-border-subtle px-2 py-0.5 text-[10px] text-text-muted">未获得</span>
                        )}
                      </div>
                      <p className="mt-1 mb-0 text-[11.5px] text-text-secondary">
                        {item.quantity > 0
                          ? `最近入库：${item.updatedAt ? formatDateTime(item.updatedAt) : "—"}`
                          : "完成采矿后有机会获得"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="m-0 font-mono text-xl leading-none font-semibold text-text-primary">{item.quantity}</p>
                      <p className="mt-1 mb-0 text-[10.5px] text-text-muted">个</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            {state.totalOres === 0 ? (
              <p className="mt-3 mb-0 text-center text-[11.5px] text-text-muted">仓库还是空的，完成一次采矿就能带回第一批矿石。</p>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
