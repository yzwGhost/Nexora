"use client";

import { useEffect, useState } from "react";

import { Progress } from "@/components/ui/progress";
import { formatStorageBytes, formatStoragePercent, getStorageUsageLevel, type StorageUsageLevel } from "@/lib/usage/format";
import type { StorageUsage } from "@/lib/usage/types";

type StorageUsageState = { status: "loading" } | { status: "error" } | { status: "ready"; usage: StorageUsage };

const LEVELS: Record<StorageUsageLevel, { indicatorClassName: string; label: string; textClassName: string }> = {
  critical: { indicatorClassName: "bg-error", label: "空间紧张，请尽快清理", textClassName: "text-error" },
  full: { indicatorClassName: "bg-error", label: "已达到存储预算", textClassName: "text-error" },
  high: { indicatorClassName: "bg-warning", label: "建议清理回收站或历史版本", textClassName: "text-warning" },
  normal: { indicatorClassName: "bg-primary", label: "用量正常", textClassName: "text-text-secondary" },
  warning: { indicatorClassName: "bg-warning", label: "用量偏高，请留意", textClassName: "text-warning" },
};

function isStorageUsage(value: unknown): value is StorageUsage {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.usedBytes === "number" && Number.isFinite(candidate.usedBytes) &&
    typeof candidate.budgetBytes === "number" && Number.isFinite(candidate.budgetBytes) && candidate.budgetBytes > 0 &&
    typeof candidate.percent === "number" && Number.isFinite(candidate.percent) &&
    typeof candidate.documentCount === "number" &&
    typeof candidate.versionCount === "number" &&
    typeof candidate.measuredAt === "string"
  );
}

function formatMeasuredAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", hourCycle: "h23", minute: "2-digit" });
}

export function StorageUsageSummary() {
  const [state, setState] = useState<StorageUsageState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadUsage() {
      try {
        const response = await fetch("/api/storage/usage", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error(`Storage usage request failed with ${response.status}.`);
        const payload: unknown = await response.json();
        if (!isStorageUsage(payload)) throw new Error("Storage usage response is invalid.");
        setState({ status: "ready", usage: payload });
      } catch {
        if (!controller.signal.aborted) setState({ status: "error" });
      }
    }

    void loadUsage();
    return () => controller.abort();
  }, [attempt]);

  if (state.status === "loading") {
    return (
      <div className="px-2 py-2 text-xs text-text-secondary" role="status">
        存储空间
        <span className="mt-1 block text-text-primary">正在读取用量…</span>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="px-2 py-2 text-xs text-text-secondary">
        <span className="block">存储空间</span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className="text-text-primary">用量暂不可用</span>
          <button
            className="rounded px-1 py-0.5 text-[11.5px] text-text-link transition-colors hover:bg-primary-subtle hover:text-primary-hover"
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((current) => current + 1);
            }}
            type="button"
          >
            重试
          </button>
        </span>
      </div>
    );
  }

  const { usage } = state;
  const percent = Math.min(100, Math.max(0, usage.percent));
  const level = LEVELS[getStorageUsageLevel(percent)];
  const measuredAt = formatMeasuredAt(usage.measuredAt);
  const percentLabel = formatStoragePercent(usage.percent);

  return (
    <div className="px-2 py-2 text-xs text-text-secondary">
      <div className="flex items-baseline justify-between gap-2">
        <span>存储空间</span>
        <strong className="font-mono text-[11px] font-semibold text-text-primary">
          {formatStorageBytes(usage.usedBytes)} / {formatStorageBytes(usage.budgetBytes)}
        </strong>
      </div>
      <Progress
        aria-label="存储空间用量"
        aria-valuetext={`已用 ${percentLabel}`}
        className="mt-2 h-1.5 bg-surface-overlay"
        indicatorClassName={level.indicatorClassName}
        value={percent}
      />
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
        <span className={level.textClassName}>{level.label}</span>
        <span className="whitespace-nowrap">已用 {percentLabel}</span>
      </div>
      <p className="mt-1 mb-0 text-[11px] text-text-secondary">
        含回收站与历史版本{measuredAt ? ` · ${measuredAt} 统计` : ""}
      </p>
    </div>
  );
}
