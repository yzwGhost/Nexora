import Link from "next/link";
import { ArrowRight, Clock, FileText, FolderOpen, HardDrive, History } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileTypeIcon } from "@/components/workspace/file-type-icon";
import type { OverviewData, OverviewDocument } from "@/lib/overview/types";

function formatRelative(iso: string | null) {
  if (!iso) return "—";
  const timestamp = new Date(iso).getTime();
  if (!Number.isFinite(timestamp)) return "—";
  const diff = Date.now() - timestamp;
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return new Date(iso).toLocaleDateString("zh-CN");
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("zh-CN", { day: "2-digit", hour: "2-digit", minute: "2-digit", month: "2-digit" });
}

function documentHref(document: OverviewDocument) {
  return document.kind === "markdown"
    ? `/editor?documentId=${encodeURIComponent(document.id)}`
    : `/preview?documentId=${encodeURIComponent(document.id)}`;
}

export function OverviewView({ data }: { data: OverviewData }) {
  const metrics = [
    {
      detail: data.activeSessions > 0 ? "当前有效登录会话" : "暂无有效会话",
      icon: HardDrive,
      label: "已同步设备",
      value: String(data.activeSessions),
    },
    {
      detail: data.totalDocuments > 0 ? `全部文件共 ${data.totalDocuments} 个` : "创建首篇文档后显示",
      icon: FileText,
      label: "Markdown 文档",
      value: String(data.markdownDocuments),
    },
    {
      detail: data.lastSyncedAt ? `最近更新 ${formatDateTime(data.lastSyncedAt)}` : "尚未上传文件",
      icon: Clock,
      label: "最近同步",
      value: formatRelative(data.lastSyncedAt),
    },
  ];

  return (
    <div className="overview-view">
      <section aria-label="工作空间概览" className="mb-[34px] grid grid-cols-1 gap-3.5 md:grid-cols-[1.45fr_1fr_1fr]">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Card className="min-h-[138px] gap-0 rounded-[10px] py-0 shadow-none" key={metric.label}>
              <CardHeader className="flex flex-row items-center justify-between gap-2 px-[18px] pt-[18px]">
                <CardTitle className="m-0 text-[13px] font-medium text-text-secondary">{metric.label}</CardTitle>
                <Icon aria-hidden="true" className="size-4 text-text-muted" />
              </CardHeader>
              <CardContent className="px-[18px] pb-[18px]">
                <p className="mt-5 mb-1.5 text-[27px] leading-none font-semibold tracking-[-0.04em] text-text-primary">{metric.value}</p>
                <p className="m-0 text-xs text-text-secondary">{metric.detail}</p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="grid grid-cols-1 gap-[22px] lg:grid-cols-[1.37fr_1fr]">
        <Card className="gap-0 rounded-[10px] py-0 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border-subtle px-[18px] py-3.5">
            <CardTitle className="text-base font-semibold text-text-primary">最近访问</CardTitle>
            <Button asChild className="h-auto p-0 text-xs text-text-link no-underline hover:underline" size="xs" variant="link">
              <Link href="/files">
                查看文件
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          {data.recentDocuments.length > 0 ? (
            <ul className="divide-y divide-border-subtle">
              {data.recentDocuments.map((document) => (
                <li key={document.id}>
                  <Link className="flex items-center justify-between gap-3 px-[18px] py-3 text-text-primary no-underline transition-colors hover:bg-surface-hover" href={documentHref(document)}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <FileTypeIcon decorative={false} kind={document.kind} size={20} />
                      <span className="truncate text-sm">{document.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-text-muted">{formatRelative(document.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <CardContent className="grid min-h-[245px] place-content-center place-items-center p-7 text-center">
              <span aria-hidden="true" className="mb-3.5 grid size-[34px] place-items-center rounded-lg bg-primary-subtle text-primary">
                <FolderOpen className="size-4" />
              </span>
              <h1 className="m-0 text-base font-semibold text-text-primary">从第一个文件开始</h1>
              <p className="mx-auto mt-1.5 mb-0 max-w-[300px] text-[13px] leading-relaxed text-text-secondary">上传或创建 Markdown 后，最近文件会显示在这里。</p>
            </CardContent>
          )}
        </Card>
        <Card className="gap-0 rounded-[10px] py-0 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border-subtle px-[18px] py-3.5">
            <CardTitle className="text-base font-semibold text-text-primary">活动</CardTitle>
            <Badge className="font-normal text-text-secondary" variant="secondary">
              {data.activities.length > 0 ? `最近 ${data.activities.length} 条` : "暂无记录"}
            </Badge>
          </CardHeader>
          {data.activities.length > 0 ? (
            <ol className="divide-y divide-border-subtle">
              {data.activities.map((activity) => (
                <li className="flex items-start justify-between gap-3 px-[18px] py-3" key={activity.id}>
                  <span className="flex min-w-0 items-start gap-2.5">
                    <History aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-text-muted" />
                    <span className="min-w-0 text-sm text-text-secondary">
                      更新了{" "}
                      <Link className="text-text-primary underline-offset-2 hover:underline" href={`/preview?documentId=${encodeURIComponent(activity.documentId)}`}>
                        {activity.documentName}
                      </Link>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Badge className="font-mono text-[10px] text-text-secondary" variant="outline">v{activity.versionNumber}</Badge>
                    <span className="text-xs whitespace-nowrap text-text-muted">{formatRelative(activity.createdAt)}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <CardContent className="grid min-h-[245px] place-content-center place-items-center p-7 text-center">
              <span aria-hidden="true" className="mb-3.5 grid size-[34px] place-items-center rounded-lg bg-accent-background text-file-markdown">
                <History className="size-4" />
              </span>
              <h2 className="m-0 text-base font-semibold text-text-primary">工作记录将在这里出现</h2>
              <p className="mx-auto mt-1.5 mb-0 max-w-[300px] text-[13px] leading-relaxed text-text-secondary">上传、保存和版本恢复都会保留清晰的活动记录。</p>
            </CardContent>
          )}
        </Card>
      </section>
    </div>
  );
}
