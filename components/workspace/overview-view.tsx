"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent, type CSSProperties } from "react";
import { ArrowRight, Camera, FilePlus2, History, Pencil } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useWorkspaceAccount } from "@/components/workspace/account-context";
import { RecentImages } from "@/components/workspace/recent-images";
import { StorageUsageSummary } from "@/components/workspace/storage-usage-summary";
import { createAvatarDataUrl } from "@/lib/account/avatar";
import type { OverviewActivity, OverviewActivityDay, OverviewData, OverviewDocumentKind } from "@/lib/overview/types";
import { cn } from "@/lib/utils";

const KIND_DOT: Record<OverviewDocumentKind, string> = {
  image: "bg-file-image",
  markdown: "bg-file-markdown",
  pdf: "bg-file-pdf",
};

const KIND_LABEL: Record<OverviewDocumentKind, string> = {
  image: "图片",
  markdown: "Markdown",
  pdf: "PDF",
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toDateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUpdated(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.toDateString() === now.toDateString()) return `今天 ${time} 更新`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `昨天 ${time} 更新`;
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日更新`;
}

function formatMonth(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`;
}

function formatMonthDay(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

function formatActivityAction(activity: OverviewActivity) {
  if (activity.action === "update") {
    return activity.documentKind === "image" && activity.versionNumber === 1 ? "上传图片" : `第 ${activity.versionNumber} 版`;
  }
  return activity.detail || "更新";
}

type Heatmap = {
  cells: Array<{ count: number; date: string; inYear: boolean; level: number }>;
  monthLabels: Array<{ column: number; label: string }>;
  weeks: number;
};

function buildHeatmap(year: number, days: OverviewActivityDay[]): Heatmap {
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const firstDay = new Date(year, 0, 1);
  const lastDay = new Date(year, 11, 31);
  const start = new Date(firstDay);
  start.setDate(start.getDate() - start.getDay());
  const totalDays = Math.round((lastDay.getTime() - start.getTime()) / 86_400_000) + 1;
  const weeks = Math.ceil(totalDays / 7);
  const cells: Heatmap["cells"] = [];

  for (let index = 0; index < weeks * 7; index += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const inYear = date.getFullYear() === year;
    const key = toDateKey(date);
    const count = inYear ? counts.get(key) ?? 0 : 0;
    const level = count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
    cells.push({ count, date: key, inYear, level });
  }

  const monthLabels: Heatmap["monthLabels"] = [];
  let lastColumn = -1;
  for (let month = 0; month < 12; month += 1) {
    const firstOfMonth = new Date(year, month, 1);
    const column = Math.floor((firstOfMonth.getTime() - start.getTime()) / (7 * 86_400_000));
    if (column === lastColumn) continue;
    lastColumn = column;
    monthLabels.push({ column, label: `${month + 1} 月` });
  }

  return { cells, monthLabels, weeks };
}

type ActivityGroup = { items: OverviewActivity[]; key: string; label: string };

function groupActivitiesByMonth(activities: OverviewActivity[]): ActivityGroup[] {
  const groups: ActivityGroup[] = [];
  for (const activity of activities) {
    const date = new Date(activity.createdAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    let group = groups.find((item) => item.key === key);
    if (!group) {
      group = { items: [], key, label: formatMonth(activity.createdAt) };
      groups.push(group);
    }
    group.items.push(activity);
  }
  return groups;
}

const actionButtonClass =
  "mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-border-default bg-surface px-4 text-[13px] font-medium text-text-primary transition-colors hover:border-border-strong hover:bg-surface-hover";

export function OverviewView({ data }: { data: OverviewData }) {
  const { openAccount, profile, setProfile } = useWorkspaceAccount();
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || isUploadingAvatar) return;
    setIsUploadingAvatar(true);
    setAvatarError(null);
    try {
      const avatarUrl = await createAvatarDataUrl(file);
      const response = await fetch("/api/account", {
        body: JSON.stringify({ avatarUrl }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; user?: { avatarUrl: string | null; username: string } };
      if (!response.ok || !data.user) throw new Error(data.error ?? "头像上传失败，请稍后重试。");
      setProfile(data.user);
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : "头像上传失败，请稍后重试。");
    } finally {
      setIsUploadingAvatar(false);
    }
  }
  const heatmap = buildHeatmap(data.activityYear, data.activityDays);
  const activityGroups = groupActivitiesByMonth(data.activities);
  const currentYear = new Date().getFullYear();
  const stats = [
    { label: "全部文件", value: data.totalDocuments },
    { label: "Markdown 文档", value: data.markdownDocuments },
    { label: "文件夹", value: data.folderCount },
    { label: "已同步设备", value: data.activeSessions },
  ];
  const initial = profile.username.slice(0, 1).toUpperCase();

  return (
    <div className="overview-page">
      <div className="overview-layout">
        <aside aria-label="个人资料" className="overview-sidebar">
          <button
            aria-label="修改头像"
            className="group relative mx-auto block w-[236px] max-w-full cursor-pointer rounded-full disabled:cursor-wait"
            disabled={isUploadingAvatar}
            onClick={() => avatarInputRef.current?.click()}
            type="button"
          >
            <span className="block aspect-square overflow-hidden rounded-full border-2 border-primary/50 bg-primary-subtle shadow-[0_12px_36px_rgba(0,0,0,0.5),0_0_0_6px_rgba(250,178,131,0.06)]">
              <Avatar className="size-full">
                {profile.avatarUrl ? <AvatarImage alt={profile.username} src={profile.avatarUrl} /> : null}
                <AvatarFallback className="bg-primary-subtle font-mono text-5xl font-bold text-primary">{initial}</AvatarFallback>
              </Avatar>
            </span>
            <span
              aria-hidden="true"
              className="absolute inset-0 grid place-content-center justify-items-center gap-1.5 rounded-full bg-black/65 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              <Camera className="size-6" />
              <span className="text-xs font-medium">{isUploadingAvatar ? "上传中…" : "修改头像"}</span>
            </span>
          </button>
          <input
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="visually-hidden"
            id="overview-avatar-input"
            onChange={(event) => void handleAvatarChange(event)}
            ref={avatarInputRef}
            type="file"
          />
          {avatarError ? <p className="mt-2 mb-0 text-center text-xs text-error" role="alert">{avatarError}</p> : null}
          <h1 className="mt-[18px] mb-0.5 text-[23px] leading-tight font-semibold tracking-[-0.2px] text-text-primary">{profile.username}</h1>
          <p className="m-0 text-sm font-light text-text-secondary">个人工作空间</p>
          <p className="mt-3 mb-0 text-[12.5px] leading-[1.7] text-text-secondary">管理 Markdown、PDF 和图片的个人数字工作空间。</p>
          <button className={actionButtonClass} onClick={openAccount} type="button">
            <Pencil aria-hidden="true" className="size-3.5" />
            编辑资料
          </button>
          <div className="my-[22px] h-px bg-border-subtle" />
          <dl className="m-0 grid gap-3">
            {stats.map((stat) => (
              <div className="flex items-center justify-between gap-3 text-[12.5px] text-text-secondary" key={stat.label}>
                <dt className="m-0">{stat.label}</dt>
                <dd className="m-0 font-mono text-[12.5px] font-semibold text-text-primary">{stat.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 rounded-[10px] border border-border-default bg-surface/65">
            <StorageUsageSummary />
          </div>
        </aside>

        <div className="overview-main">
          <section aria-labelledby="overview-recent-heading">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="m-0 text-base font-semibold text-text-primary" id="overview-recent-heading">最近文件</h2>
              <Link className="inline-flex items-center gap-1 text-xs text-text-link hover:underline" href="/files">
                查看全部
                <ArrowRight aria-hidden="true" className="size-3" />
              </Link>
            </div>
            {data.recentDocuments.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {data.recentDocuments.map((document) => (
                  <article className="flex min-h-[108px] min-w-0 flex-col rounded-lg border border-border-default bg-surface/70 px-4 py-3.5 transition-colors hover:border-border-strong" key={document.id}>
                    <div className="flex items-start justify-between gap-2.5">
                      <Link
                        className="flex min-w-0 items-center gap-2 text-left text-[13.5px] font-semibold text-primary hover:underline"
                        href={`/files/${encodeURIComponent(document.id)}`}
                      >
                        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", KIND_DOT[document.kind])} />
                        <span className="truncate">{document.name}</span>
                      </Link>
                      <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-border-default px-2.5 text-[10.5px] text-text-secondary">
                        {KIND_LABEL[document.kind]}
                      </span>
                    </div>
                    <p className="mt-2 mb-0 truncate text-xs text-text-secondary">
                      {document.folderPath ?? "未分类"} · {formatUpdated(document.updatedAt)}
                    </p>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-2.5 text-[11.5px] text-text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className={cn("size-2 rounded-full", KIND_DOT[document.kind])} />
                        {KIND_LABEL[document.kind]}
                      </span>
                      <span>{formatBytes(document.sizeBytes)}</span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="grid min-h-[180px] place-items-center rounded-lg border border-dashed border-border-default bg-surface/40 p-7 text-center">
                <div>
                  <span aria-hidden="true" className="mx-auto mb-3 grid size-9 place-items-center rounded-lg bg-primary-subtle text-primary">
                    <FilePlus2 className="size-4" />
                  </span>
                  <p className="m-0 text-sm font-semibold text-text-primary">从第一个文件开始</p>
                  <p className="mx-auto mt-1.5 mb-0 max-w-[300px] text-[13px] leading-relaxed text-text-secondary">上传或创建 Markdown 后，最近文件会显示在这里。</p>
                </div>
              </div>
            )}
          </section>

          <RecentImages />

          <section aria-labelledby="overview-heatmap-heading">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="m-0 text-base font-semibold text-text-primary" id="overview-heatmap-heading">
                <strong className="font-semibold">{data.activityTotal}</strong> 次文件与图片更新 · {data.activityYear} 年
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_96px]">
              <div className="min-w-0 overflow-hidden rounded-lg border border-border-default bg-surface/60 px-4 pt-3.5 pb-3">
                <div className="overflow-x-auto pb-1">
                  <div className="overview-heatmap-scroll" style={{ "--heatmap-weeks": heatmap.weeks } as CSSProperties}>
                    <div className="overview-heatmap-months">
                      {heatmap.monthLabels.map((month) => (
                        <span key={`${month.label}-${month.column}`} style={{ gridColumnStart: month.column + 1 }}>{month.label}</span>
                      ))}
                    </div>
                    <div aria-label={`${data.activityYear} 年文件与图片更新热力图`} className="overview-heatmap" role="img" style={{ "--heatmap-weeks": heatmap.weeks } as CSSProperties}>
                      <span aria-hidden="true" className="overview-heatmap-day" style={{ gridColumn: 1, gridRow: 2 }}>一</span>
                      <span aria-hidden="true" className="overview-heatmap-day" style={{ gridColumn: 1, gridRow: 4 }}>三</span>
                      <span aria-hidden="true" className="overview-heatmap-day" style={{ gridColumn: 1, gridRow: 6 }}>五</span>
                      {heatmap.cells.map((cell, index) => (
                        <span
                          className={cn("overview-heatmap-cell", cell.level > 0 && `is-level-${cell.level}`)}
                          key={cell.date}
                          style={{ gridColumn: Math.floor(index / 7) + 2, gridRow: (index % 7) + 1 }}
                          title={cell.inYear ? `${cell.date}：${cell.count} 次更新` : undefined}
                        />
                      ))}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-6 text-[10.5px] text-text-muted">
                      <span>上传图片、编辑和创建文档都会计入活动</span>
                      <span className="inline-flex items-center gap-1">
                        少
                        <span aria-hidden="true" className="overview-heatmap-cell" />
                        <span aria-hidden="true" className="overview-heatmap-cell is-level-1" />
                        <span aria-hidden="true" className="overview-heatmap-cell is-level-2" />
                        <span aria-hidden="true" className="overview-heatmap-cell is-level-3" />
                        <span aria-hidden="true" className="overview-heatmap-cell is-level-4" />
                        多
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <nav aria-label="年份切换" className="flex flex-wrap gap-1 lg:flex-col">
                {data.availableYears.map((year) => (
                  <Link
                    aria-current={year === data.activityYear ? "page" : undefined}
                    className={cn(
                      "flex h-7 w-24 items-center rounded-md px-3 text-[12.5px] transition-colors",
                      year === data.activityYear ? "bg-primary font-semibold text-primary-foreground" : "text-text-primary hover:bg-surface-hover",
                    )}
                    href={year === currentYear ? "/" : `/?year=${year}`}
                    key={year}
                  >
                    {year}
                  </Link>
                ))}
              </nav>
            </div>
          </section>

          <section aria-labelledby="overview-activity-heading">
            <div className="mb-2 flex items-center justify-between gap-4">
              <h2 className="m-0 text-base font-semibold text-text-primary" id="overview-activity-heading">活动记录</h2>
            </div>
            {activityGroups.length > 0 ? (
              <div className="mt-1">
                {activityGroups.map((group) => (
                  <div key={group.key}>
                    <div className="mt-5 mb-2.5 flex items-center gap-3 first:mt-2">
                      <h3 className="m-0 text-[12.5px] font-semibold whitespace-nowrap text-text-primary">{group.label}</h3>
                      <span aria-hidden="true" className="h-px flex-1 bg-border-subtle" />
                    </div>
                    <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-2.5 pb-4">
                      <div className="flex justify-center">
                        <span className="relative z-[1] grid size-[26px] place-items-center rounded-full border border-border-default bg-surface text-text-secondary">
                          <History aria-hidden="true" className="size-3.5" />
                        </span>
                      </div>
                      <div className="min-w-0 pt-0.5">
                        <div className="mb-2.5 text-[13.5px] font-semibold text-text-primary">记录了 {group.items.length} 项活动</div>
                        <ul className="m-0 flex list-none flex-col gap-1 p-0">
                          {group.items.map((activity) => (
                            <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 pl-4 text-[12.5px] sm:grid-cols-[minmax(0,1fr)_auto_68px]" key={activity.id}>
                              <Link
                                className="flex min-w-0 items-center gap-2 text-left font-medium text-text-link hover:underline"
                                href={activity.documentKind === "image" ? `/images?image=${encodeURIComponent(activity.documentId)}` : `/files/${encodeURIComponent(activity.documentId)}`}
                              >
                                <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", KIND_DOT[activity.documentKind])} />
                                <span className="truncate">{activity.documentName}</span>
                              </Link>
                              <span className="inline-flex items-center gap-1.5 text-[11.5px] whitespace-nowrap text-text-muted">
                                <span aria-hidden="true" className={cn("size-2 rounded-full", KIND_DOT[activity.documentKind])} />
                                {KIND_LABEL[activity.documentKind]} · {formatActivityAction(activity)}
                              </span>
                              <span className="col-start-2 row-start-2 text-right text-[11.5px] whitespace-nowrap text-text-muted sm:col-start-3 sm:row-start-1">
                                {formatMonthDay(activity.createdAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid min-h-[160px] place-items-center rounded-lg border border-dashed border-border-default bg-surface/40 p-7 text-center">
                <div>
                  <span aria-hidden="true" className="mx-auto mb-3 grid size-9 place-items-center rounded-lg bg-accent-background text-file-markdown">
                    <History className="size-4" />
                  </span>
                  <p className="m-0 text-sm font-semibold text-text-primary">工作记录将在这里出现</p>
                  <p className="mx-auto mt-1.5 mb-0 max-w-[300px] text-[13px] leading-relaxed text-text-secondary">上传和保存都会保留清晰的活动记录。</p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

    </div>
  );
}
