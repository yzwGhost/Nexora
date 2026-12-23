import Link from "next/link";
import { Home as HomeIcon } from "lucide-react";

import { GameSidebar } from "@/components/game/game-sidebar";
import { Button } from "@/components/ui/button";
import { ORE_TYPES } from "@/lib/game/config";
import type { GameState } from "@/lib/game/types";

export function HomesteadView({ state }: Readonly<{ state: GameState }>) {
  const stats = [
    { label: "矿石总数", value: state.totalOres },
    { label: "已收集矿种", value: `${state.ownedOreTypes} / ${ORE_TYPES.length}` },
    { label: "完成采矿", value: state.completedMiningCount },
  ];

  return (
    <div className="overview-page">
      <div className="overview-layout">
        <GameSidebar description="家园建设即将开放，之后可以在这里布置自己的小天地。" stats={stats} />

        <div className="overview-main">
          <section
            aria-labelledby="homestead-heading"
            className="grid min-h-[440px] place-items-center rounded-xl border border-dashed border-border-default bg-surface/40 p-8 text-center"
          >
            <div className="max-w-[420px]">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-accent/25 bg-accent-background text-accent">
                <HomeIcon aria-hidden="true" className="size-6" />
              </span>
              <p className="mt-5 mb-0 text-[10.5px] font-medium tracking-[0.18em] text-accent uppercase">Homestead</p>
              <h2 className="mt-1.5 mb-0 text-xl font-semibold text-text-primary" id="homestead-heading">家园正在筹备中</h2>
              <p className="mt-2 mb-0 text-[13px] leading-relaxed text-text-secondary">
                之后可以在这里建造房屋、布置庭院，把采矿和种植带回的资源变成自己的小天地。
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] text-text-secondary">
                <span className="rounded-full border border-border-default bg-background/40 px-2.5 py-1">建筑</span>
                <span className="rounded-full border border-border-default bg-background/40 px-2.5 py-1">庭院</span>
                <span className="rounded-full border border-border-default bg-background/40 px-2.5 py-1">装饰</span>
              </div>
              <Button asChild className="mt-6" size="sm" variant="outline">
                <Link href="/">返回主页</Link>
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
