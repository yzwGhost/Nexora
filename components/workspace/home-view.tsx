"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, Crosshair, Pickaxe, Sprout, Warehouse } from "lucide-react";

import { GameSidebar } from "@/components/game/game-sidebar";
import { OreIcon } from "@/components/game/ore-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { MINING_DURATIONS, ORE_TYPES, type MiningDurationSeconds } from "@/lib/game/config";
import { formatClock, formatCountdown, formatDateTime, formatDuration } from "@/lib/game/format";
import type { GameState, MiningHistoryItem } from "@/lib/game/types";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    accent: "#FAB283",
    actionLabel: "开始采矿",
    description: "选择采矿时长，到点自动结算并带回矿石。",
    english: "Mining",
    icon: Pickaxe,
    id: "mining",
    label: "采矿",
  },
  {
    accent: "#7FD88F",
    actionLabel: "即将开放",
    description: "播种、浇水，等待作物成熟。",
    english: "Planting",
    icon: Sprout,
    id: "planting",
    label: "种植",
  },
  {
    accent: "#9D7CD8",
    actionLabel: "即将开放",
    description: "深入林地追踪猎物，带回食材与材料。",
    english: "Hunting",
    icon: Crosshair,
    id: "hunting",
    label: "狩猎",
  },
] as const;

type FeatureId = (typeof FEATURES)[number]["id"];
type ComingSoonFeature = Exclude<FeatureId, "mining">;

function rewardOres(rewards: Record<string, number>) {
  return ORE_TYPES.filter((ore) => (rewards[ore.id] ?? 0) > 0);
}

export function HomeView({ initialState }: Readonly<{ initialState: GameState }>) {
  const [state, setState] = useState(initialState);
  const [now, setNow] = useState(() => {
    const serverNow = Date.parse(initialState.serverNow);
    return Number.isFinite(serverNow) ? serverNow : 0;
  });
  const [isMiningDialogOpen, setIsMiningDialogOpen] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState<MiningDurationSeconds>(MINING_DURATIONS[0].seconds);
  const [isStarting, setIsStarting] = useState(false);
  const [miningError, setMiningError] = useState<string | null>(null);
  const [comingSoon, setComingSoon] = useState<ComingSoonFeature | null>(null);
  const [completion, setCompletion] = useState<MiningHistoryItem | null>(null);
  const refreshingRef = useRef(false);
  const knownCompletedIdsRef = useRef(new Set(initialState.recentMining.map((item) => item.id)));

  const refreshState = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    try {
      const response = await fetch("/api/game/mining", { cache: "no-store" });
      if (!response.ok) return;
      const payload = (await response.json().catch(() => null)) as { state?: GameState } | null;
      if (!payload?.state) return;
      const nextState = payload.state;
      const unseen = nextState.recentMining.find((item) => !knownCompletedIdsRef.current.has(item.id)) ?? null;
      for (const item of nextState.recentMining) knownCompletedIdsRef.current.add(item.id);
      setState(nextState);
      setNow(Date.now());
      if (unseen) setCompletion(unseen);
    } catch {
      // Keep the countdown visible; the next tick will retry.
    } finally {
      refreshingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const active = state.activeMining;
    if (!active) return undefined;
    const endsAt = Date.parse(active.endsAt);
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (Number.isFinite(endsAt) && current >= endsAt) void refreshState();
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [refreshState, state.activeMining]);

  const activeMining = state.activeMining;
  const activeEndsAt = activeMining ? Date.parse(activeMining.endsAt) : Number.NaN;
  const remainingMs = activeMining && Number.isFinite(activeEndsAt) ? Math.max(0, activeEndsAt - now) : 0;
  const countdown = formatCountdown(remainingMs);
  const progress = activeMining
    ? Math.min(100, Math.max(0, ((activeMining.durationSeconds * 1000 - remainingMs) / (activeMining.durationSeconds * 1000)) * 100))
    : 0;
  const stats = [
    { label: "矿石总数", value: state.totalOres },
    { label: "已收集矿种", value: `${state.ownedOreTypes} / ${ORE_TYPES.length}` },
    { label: "完成采矿", value: state.completedMiningCount },
  ];
  const comingSoonFeature = comingSoon ? FEATURES.find((item) => item.id === comingSoon) ?? null : null;

  function handleFeatureClick(featureId: FeatureId) {
    if (featureId === "mining") {
      if (state.activeMining) {
        document.getElementById("mining-status")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      setMiningError(null);
      setIsMiningDialogOpen(true);
      return;
    }
    setComingSoon(featureId);
  }

  async function handleStartMining() {
    if (isStarting) return;
    setIsStarting(true);
    setMiningError(null);
    try {
      const response = await fetch("/api/game/mining", {
        body: JSON.stringify({ durationSeconds: selectedDuration }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; state?: GameState };
      if (!response.ok || !payload.state) {
        setMiningError(payload.error ?? "开始采矿失败，请稍后重试。");
        return;
      }
      for (const item of payload.state.recentMining) knownCompletedIdsRef.current.add(item.id);
      setState(payload.state);
      setNow(Date.now());
      setIsMiningDialogOpen(false);
    } catch {
      setMiningError("网络异常，请稍后重试。");
    } finally {
      setIsStarting(false);
    }
  }

  return (
    <>
      <div className="overview-page">
        <div className="overview-layout">
          <GameSidebar
            description="在矿脉、农田与林地之间，经营属于你的个人游戏空间。"
            stats={stats}
          />

          <div className="overview-main">
            <section aria-labelledby="home-games-heading">
              <div className="mb-3 flex items-end justify-between gap-4">
                <div>
                  <h2 className="m-0 text-base font-semibold text-text-primary" id="home-games-heading">游戏大厅</h2>
                  <p className="mt-1 mb-0 text-xs text-text-secondary">选择一项活动，开始今天的冒险。</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border-default bg-surface/60 px-2.5 py-1 text-[11px] text-text-secondary">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
                  个人空间
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {FEATURES.map((feature) => {
                  const FeatureIcon = feature.icon;
                  const isMining = feature.id === "mining";
                  return (
                    <button
                      aria-label={`${feature.label}：${feature.description}`}
                      className="group relative flex min-h-[204px] cursor-pointer flex-col overflow-hidden rounded-xl border border-border-default bg-surface/70 p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:bg-surface-hover focus-visible:border-primary/60"
                      key={feature.id}
                      onClick={() => handleFeatureClick(feature.id)}
                      type="button"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-14 -right-14 size-36 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-35"
                        style={{ backgroundColor: feature.accent }}
                      />
                      <span className="relative flex items-center justify-between gap-2">
                        <span
                          className="grid size-11 place-items-center rounded-xl border"
                          style={{ backgroundColor: `${feature.accent}14`, borderColor: `${feature.accent}33`, color: feature.accent }}
                        >
                          <FeatureIcon aria-hidden="true" className="size-5" />
                        </span>
                        <span className="rounded-full border border-border-default bg-background/30 px-2 py-0.5 text-[10px] tracking-[0.12em] text-text-muted uppercase">
                          {feature.english}
                        </span>
                      </span>
                      <span className="relative mt-5 block">
                        <span className="block text-[17px] font-semibold text-text-primary">{feature.label}</span>
                        <span className="mt-1.5 block text-[12.5px] leading-relaxed text-text-secondary">{feature.description}</span>
                      </span>
                      <span className="relative mt-auto flex items-center justify-between gap-2 pt-5 text-xs font-medium" style={{ color: feature.accent }}>
                        <span>{isMining && activeMining ? "采矿进行中" : feature.actionLabel}</span>
                        {isMining && activeMining ? (
                          <span className="font-mono text-text-secondary">{countdown}</span>
                        ) : (
                          <ArrowRight aria-hidden="true" className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section aria-labelledby="mining-status-heading" id="mining-status">
              <div className="mb-3 flex items-center justify-between gap-4">
                <h2 className="m-0 text-base font-semibold text-text-primary" id="mining-status-heading">当前采矿</h2>
                {activeMining ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] text-primary">
                    <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-primary" />
                    采集中
                  </span>
                ) : (
                  <Link className="inline-flex items-center gap-1 text-xs text-text-link hover:underline" href="/warehouse">
                    查看仓库
                    <ArrowRight aria-hidden="true" className="size-3" />
                  </Link>
                )}
              </div>

              {activeMining ? (
                <div className="relative overflow-hidden rounded-xl border border-primary/25 bg-primary/[0.06] p-6">
                  <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-20 size-56 rounded-full bg-primary/10 blur-3xl" />
                  <div className="relative flex flex-wrap items-start justify-between gap-5">
                    <div className="min-w-0">
                      <p className="m-0 text-[10.5px] font-medium tracking-[0.18em] text-primary uppercase">Mining in progress</p>
                      <div
                        aria-label={`采矿剩余时间 ${countdown}`}
                        className="mt-2 font-mono text-[42px] leading-none font-semibold tracking-tight text-text-primary tabular-nums"
                        role="timer"
                      >
                        {countdown}
                      </div>
                      <p className="mt-3 mb-0 text-xs leading-relaxed text-text-secondary">
                        采矿时长 {formatDuration(activeMining.durationSeconds)} · 预计 {formatClock(activeMining.endsAt)} 完成
                      </p>
                    </div>
                    <OreIcon oreId="diamond" size="lg" />
                  </div>
                  <Progress aria-label="采矿进度" className="relative mt-5 h-2 bg-white/10" value={progress} />
                  <div className="relative mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-text-muted">
                    <span>完成后七种矿石各随机获得 0~10 个</span>
                    <span>收获自动存入仓库</span>
                  </div>
                  <div className="relative mt-5 flex flex-wrap gap-2">
                    {ORE_TYPES.map((ore) => (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border-default bg-background/40 py-1 pr-2.5 pl-1 text-[11px] text-text-secondary" key={ore.id}>
                        <OreIcon oreId={ore.id} size="xs" />
                        {ore.name}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-default bg-surface/40 px-6 py-9 text-center">
                  <span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Pickaxe className="size-5" />
                  </span>
                  <p className="mt-3 mb-0 text-sm font-semibold text-text-primary">矿脉正在等待开采</p>
                  <p className="mx-auto mt-1.5 mb-0 max-w-[380px] text-xs leading-relaxed text-text-secondary">
                    选择采矿时间后会自动开始，倒计时结束时随机获得矿石并存入仓库。
                  </p>
                  <Button
                    className="mt-4"
                    onClick={() => {
                      setMiningError(null);
                      setIsMiningDialogOpen(true);
                    }}
                    size="sm"
                    type="button"
                  >
                    <Pickaxe aria-hidden="true" />
                    选择时间采矿
                  </Button>
                </div>
              )}
            </section>

            <section aria-labelledby="recent-mining-heading">
              <div className="mb-3 flex items-center justify-between gap-4">
                <h2 className="m-0 text-base font-semibold text-text-primary" id="recent-mining-heading">最近收获</h2>
                <Link className="inline-flex items-center gap-1 text-xs text-text-link hover:underline" href="/warehouse">
                  全部库存
                  <ArrowRight aria-hidden="true" className="size-3" />
                </Link>
              </div>
              {state.recentMining.length > 0 ? (
                <ul className="m-0 grid list-none gap-2.5 p-0">
                  {state.recentMining.map((item) => {
                    const gained = rewardOres(item.rewards);
                    return (
                      <li className="rounded-lg border border-border-default bg-surface/60 px-4 py-3" key={item.id}>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text-primary">
                            <Clock3 aria-hidden="true" className="size-3.5 text-text-muted" />
                            {formatDateTime(item.completedAt)}
                          </span>
                          <span className="rounded-full border border-border-default px-2 py-0.5 text-[10.5px] text-text-muted">
                            {formatDuration(item.durationSeconds)}
                          </span>
                          <span className="ml-auto text-[11.5px] font-medium text-primary">共 {item.total} 个</span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {gained.length > 0 ? (
                            gained.map((ore) => (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-border-default bg-background/40 py-1 pr-2.5 pl-1 text-[11px] text-text-secondary" key={ore.id}>
                                <OreIcon oreId={ore.id} size="xs" />
                                {ore.name}
                                <strong className="font-mono font-semibold text-text-primary">{item.rewards[ore.id]}</strong>
                              </span>
                            ))
                          ) : (
                            <span className="text-[11.5px] text-text-muted">这次没有带回矿石</span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-lg border border-dashed border-border-default bg-surface/40 px-5 py-7 text-center">
                  <p className="m-0 text-[13px] font-medium text-text-primary">还没有采矿记录</p>
                  <p className="mt-1 mb-0 text-xs text-text-secondary">完成第一次采矿后，收获会显示在这里。</p>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      <Dialog
        open={isMiningDialogOpen}
        onOpenChange={(open) => {
          if (isStarting) return;
          setIsMiningDialogOpen(open);
          if (!open) setMiningError(null);
        }}
      >
        <DialogContent className="border-border-default bg-surface-elevated sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>开始采矿</DialogTitle>
            <DialogDescription>
              选择采矿时长。倒计时结束后会自动结算，七种矿石各有 0~10 个随机收获。
            </DialogDescription>
          </DialogHeader>
          <div aria-label="选择采矿时间" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" role="group">
            {MINING_DURATIONS.map((option) => {
              const isSelected = selectedDuration === option.seconds;
              return (
                <button
                  aria-pressed={isSelected}
                  className={cn(
                    "relative flex cursor-pointer flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors",
                    isSelected
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border-default bg-background/40 text-text-secondary hover:border-border-strong hover:bg-surface-hover",
                  )}
                  key={option.seconds}
                  onClick={() => setSelectedDuration(option.seconds)}
                  type="button"
                >
                  {isSelected ? <Check aria-hidden="true" className="absolute top-2 right-2 size-3.5" /> : null}
                  <span className="text-[13px] font-semibold">{option.label}</span>
                  <span className={cn("text-[10.5px]", isSelected ? "text-primary/80" : "text-text-muted")}>{option.hint}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-border-subtle bg-background/40 px-3 py-2.5 text-[12px] leading-relaxed text-text-secondary">
            <Clock3 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>同一时间只能进行一场采矿，到点后矿石会自动存入仓库。</span>
          </div>
          {miningError ? <p className="m-0 text-xs text-error" role="alert">{miningError}</p> : null}
          <DialogFooter>
            <Button disabled={isStarting} onClick={() => setIsMiningDialogOpen(false)} type="button" variant="outline">取消</Button>
            <Button disabled={isStarting} onClick={() => void handleStartMining()} type="button">
              {isStarting ? "正在开始…" : "开始采矿"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={comingSoon !== null} onOpenChange={(open) => { if (!open) setComingSoon(null); }}>
        <DialogContent className="border-border-default bg-surface-elevated sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle>{comingSoonFeature?.label ?? "新功能"}即将开放</DialogTitle>
            <DialogDescription>
              {comingSoon === "planting" ? "种植" : "狩猎"}玩法正在筹备中，敬请期待。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setComingSoon(null)} type="button">知道了</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={completion !== null} onOpenChange={(open) => { if (!open) setCompletion(null); }}>
        <DialogContent className="border-border-default bg-surface-elevated sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>采矿完成</DialogTitle>
            <DialogDescription>
              {completion ? `${formatDuration(completion.durationSeconds)} 的采矿已结算，收获已自动存入仓库。` : ""}
            </DialogDescription>
          </DialogHeader>
          {completion ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                {ORE_TYPES.map((ore) => {
                  const amount = completion.rewards[ore.id] ?? 0;
                  return (
                    <div
                      className={cn(
                        "flex items-center gap-3 rounded-lg border px-3 py-2.5",
                        amount > 0 ? "border-border-default bg-background/50" : "border-border-subtle bg-background/20 opacity-55",
                      )}
                      key={ore.id}
                    >
                      <OreIcon oreId={ore.id} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-xs font-medium text-text-primary">{ore.name}</p>
                        <p className="m-0 text-[10.5px] text-text-muted">{amount > 0 ? "已入库" : "未获得"}</p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-text-primary">+{amount}</span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs text-text-secondary">
                <span>本次共获得</span>
                <strong className="font-mono text-base text-primary">{completion.total} 个矿石</strong>
              </div>
            </>
          ) : null}
          <DialogFooter>
            <Button onClick={() => setCompletion(null)} type="button" variant="outline">知道了</Button>
            <Button asChild>
              <Link href="/warehouse" onClick={() => setCompletion(null)}>
                <Warehouse aria-hidden="true" />
                前往仓库
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
