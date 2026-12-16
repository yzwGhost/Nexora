"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MarkdownContent } from "@/components/workspace/markdown-content";
import { PdfPreview } from "@/components/workspace/pdf-preview";
import { FileTypeIcon } from "@/components/workspace/file-type-icon";
import { cn } from "@/lib/utils";

type PreviewBreadcrumb = { id: string; name: string };
type DocumentMetadata = { id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; updatedAt: string };
type VersionMetadata = { id: string; versionNumber: number; sizeBytes: number; createdAt: string };
type VersionItem = { id: string; versionNumber: number; sizeBytes: number; createdAt: string; isCurrent: boolean };
type PreviewPayload = {
  document: DocumentMetadata;
  version: VersionMetadata;
  breadcrumbs: PreviewBreadcrumb[];
} & ({ type: "markdown"; content: string } | { type: "url"; url: string; expiresAt: string });

const REFRESH_MARGIN_MS = 30_000;

function formatSize(sizeBytes: number) {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function typeLabel(document: DocumentMetadata) {
  return document.kind === "pdf" ? "PDF" : document.kind === "image" ? document.mimeType.replace("image/", "").toUpperCase() : "MD";
}

export function PreviewView({ documentId, versionId }: { documentId?: string; versionId?: string }) {
  const router = useRouter();
  const [payload, setPayload] = useState<PreviewPayload | null>(null);
  const [versions, setVersions] = useState<VersionItem[]>([]);
  const [versionError, setVersionError] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<VersionItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    if (!documentId) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    void (async () => {
      const query = versionId ? `?versionId=${encodeURIComponent(versionId)}` : "";
      setIsLoading(true);
      setMediaError(null);
      try {
        const [response, versionsResponse] = await Promise.all([
          fetch(`/api/documents/${encodeURIComponent(documentId)}/preview${query}`, { cache: "no-store", signal: controller.signal }),
          fetch(`/api/documents/${encodeURIComponent(documentId)}/versions`, { cache: "no-store", signal: controller.signal }),
        ]);
        const data = await response.json().catch(() => ({ error: "无法加载预览" })) as { error?: string };
        const versionData = await versionsResponse.json().catch(() => ({ error: "无法加载版本历史" })) as { error?: string; versions?: VersionItem[] };
        if (!cancelled) {
          if (versionsResponse.ok && Array.isArray(versionData.versions)) { setVersions(versionData.versions); setVersionError(null); }
          else { setVersions([]); setVersionError(versionData.error ?? "无法加载版本历史"); }
        }
        if (!response.ok) throw new Error(data.error ?? "无法加载预览");
        if (!cancelled) {
          setPayload(data as PreviewPayload);
          setError(null);
        }
      } catch (loadError) {
        if (cancelled || (loadError instanceof DOMException && loadError.name === "AbortError")) return;
        setPayload(null);
        setError(loadError instanceof Error ? loadError.message : "无法加载预览");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [documentId, versionId, reloadToken]);

  useEffect(() => {
    if (!payload || payload.type !== "url") return undefined;
    const millisecondsUntilRefresh = new Date(payload.expiresAt).getTime() - Date.now() - REFRESH_MARGIN_MS;
    const timer = window.setTimeout(refresh, Math.max(1000, millisecondsUntilRefresh));
    return () => window.clearTimeout(timer);
  }, [payload, refresh]);

  const handleMediaError = useCallback(() => {
    if (payload?.type === "url" && !isLoading && Date.now() >= new Date(payload.expiresAt).getTime() - 60_000) {
      refresh();
      return;
    }
    setMediaError("预览加载失败，请重新获取链接或下载文件。");
  }, [isLoading, payload, refresh]);

  async function restoreVersion(version: VersionItem) {
    if (!documentId || isRestoring) return;
    setIsRestoring(true);
    setVersionError(null);
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(version.id)}/restore`, { cache: "no-store", method: "POST" });
      const data = await response.json().catch(() => ({ error: "恢复版本失败" })) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "恢复版本失败");
      if (versionId) router.replace(`/preview?documentId=${encodeURIComponent(documentId)}`);
      refresh();
    } catch (restoreError) {
      setVersionError(restoreError instanceof Error ? restoreError.message : "恢复版本失败");
    } finally {
      setIsRestoring(false);
      setRestoreTarget(null);
    }
  }

  const downloadHref = documentId ? `/api/documents/${encodeURIComponent(documentId)}/download${versionId ? `?versionId=${encodeURIComponent(versionId)}` : ""}` : null;
  const categoryLabel = payload ? typeLabel(payload.document) : "FILE";
  const description = payload
    ? payload.document.kind === "pdf"
      ? "PDF 使用 PDF.js 渲染，加载失败时可受控下载。"
      : payload.document.kind === "image"
        ? "图片以原始色彩显示，不应用主题反色。"
        : "Markdown 从当前版本对象读取，并采用设计令牌渲染。"
    : "从文件库选择一个文件后，可在此预览或受控下载。";

  return (
    <section aria-label="文件预览" className="grid min-h-[calc(100vh-56px)] grid-cols-1 overflow-hidden border-x-0 border-t-0 border-b-0 bg-surface md:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="border-b border-border-subtle p-5 md:overflow-y-auto md:border-r md:border-b-0">
        <div className="mb-4 flex items-center gap-2.5"><FileTypeIcon kind={payload?.document.kind ?? "file"} size={42} /><span className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-text-muted">{categoryLabel}</span></div>
        <h1 className="m-0 text-[15px] font-semibold text-text-primary">{payload?.document.name ?? "尚未选择文件"}</h1>
        <p className="mt-2 mb-0 leading-relaxed text-text-secondary">{description}</p>
        <dl className="mt-7 border-t border-border-subtle">
          <div className="flex justify-between gap-2 border-b border-border-subtle py-3 text-xs">
            <dt className="text-text-muted">所在位置</dt>
            <dd className="m-0 text-right text-text-primary">{payload ? (payload.breadcrumbs.length ? payload.breadcrumbs.map((crumb) => crumb.name).join(" / ") : "全部文件") : "—"}</dd>
          </div>
          <div className="flex justify-between gap-2 border-b border-border-subtle py-3 text-xs">
            <dt className="text-text-muted">文件版本</dt>
            <dd className="m-0 text-text-primary">{payload ? `v${payload.version.versionNumber}` : "—"}</dd>
          </div>
          <div className="flex justify-between gap-2 border-b border-border-subtle py-3 text-xs">
            <dt className="text-text-muted">文件大小</dt>
            <dd className="m-0 text-text-primary">{payload ? formatSize(payload.document.sizeBytes) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-2 border-b border-border-subtle py-3 text-xs">
            <dt className="text-text-muted">存储状态</dt>
            <dd className="m-0 text-text-primary">{payload ? "已连接" : isLoading ? "加载中" : "等待选择"}</dd>
          </div>
        </dl>
        {documentId ? (
          <section aria-label="版本历史" className="version-history mt-6 border-t border-border-subtle pt-4">
            <h2 className="m-0 mb-2.5 text-[13px] font-semibold text-text-primary">版本历史</h2>
            {versions.length === 0 ? <p className="m-0 mt-1.5 text-xs text-text-secondary">暂无版本记录</p> : (
              <ol className="m-0 grid list-none gap-2 p-0">
                {versions.map((version) => (
                  <li className={cn("grid gap-1 rounded-md border p-2 text-[11px] text-text-secondary", version.isCurrent ? "current border-primary bg-primary-subtle" : "border-border-subtle")} key={version.id}>
                    <div className="flex items-center gap-1.5 text-text-primary">
                      <strong>v{version.versionNumber}</strong>
                      {version.isCurrent ? <Badge className="bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground" variant="default">当前</Badge> : null}
                    </div>
                    <time dateTime={version.createdAt}>{new Date(version.createdAt).toLocaleString("zh-CN")}</time>
                    <span>{formatSize(version.sizeBytes)}</span>
                    <div className="version-actions mt-0.5 flex gap-2">
                      <Link className="text-text-link underline underline-offset-[3px]" href={`/preview?documentId=${encodeURIComponent(documentId)}&versionId=${encodeURIComponent(version.id)}`}>查看</Link>
                      {!version.isCurrent ? (
                        <Button className="h-auto p-0 text-[11px] text-text-link underline underline-offset-[3px]" disabled={isRestoring} onClick={() => setRestoreTarget(version)} size="xs" type="button" variant="link">恢复</Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {versionError ? (
              <Alert className="mt-2 w-auto p-2" variant="destructive">
                <AlertDescription className="text-xs">{versionError}</AlertDescription>
              </Alert>
            ) : null}
          </section>
        ) : null}
        {!documentId ? <p className="mt-2 mb-0 text-sm"><Link className="text-text-link underline underline-offset-2" href="/files">前往文件库选择文件</Link></p> : null}
      </aside>
      <div className="min-w-0">
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-[18px] py-2">
          <span className="min-w-0 truncate text-text-secondary">{payload?.document.name ?? "文件预览"}</span>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {payload?.type === "url" ? (
              <Button disabled={isLoading} onClick={refresh} size="sm" type="button" variant="outline">
                <RefreshCw aria-hidden="true" />
                {isLoading ? "正在刷新…" : "刷新链接"}
              </Button>
            ) : null}
            {downloadHref ? (
              <Button asChild size="sm">
                <a className="no-underline" download href={downloadHref}>
                  <Download aria-hidden="true" />
                  下载
                </a>
              </Button>
            ) : (
              <Button disabled size="sm" variant="outline">下载</Button>
            )}
          </div>
        </header>
        <div className={cn("grid min-h-[calc(100vh-112px)] bg-background p-[35px]", payload?.type === "markdown" ? "content-start justify-items-center" : "place-items-center")}>
          {!documentId ? (
            <div className="max-w-[360px] text-center">
              <span aria-hidden="true" className="mb-3.5 block text-[32px] text-file-pdf">▧</span>
              <h2 className="m-0 text-lg font-semibold text-text-primary">选择一个文件以预览</h2>
              <p className="mt-2 mb-0 leading-relaxed text-text-secondary">图片和 PDF 会保持原始色彩，不应用深色模式反色。</p>
            </div>
          ) : null}
          {documentId && isLoading && !payload && !error ? <p className="m-0 text-text-secondary" role="status">正在加载预览…</p> : null}
          {error ? (
            <div className="max-w-[360px] text-center" role="alert">
              <span aria-hidden="true" className="mb-3.5 block text-[32px] text-file-pdf">!</span>
              <h2 className="m-0 text-lg font-semibold text-text-primary">无法加载预览</h2>
              <p className="mt-2 mb-0 leading-relaxed text-text-secondary">{error}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                {downloadHref ? <Button asChild size="sm"><a className="no-underline" download href={downloadHref}>下载文件</a></Button> : null}
                <Button onClick={refresh} size="sm" type="button" variant="outline">重新加载</Button>
              </div>
            </div>
          ) : null}
          {payload?.type === "markdown" ? (
            <article className="preview-markdown">
              <MarkdownContent content={payload.content} />
            </article>
          ) : null}
          {payload?.type === "url" && payload.document.kind === "image" && !mediaError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt={payload.document.name} className="preview-image" decoding="async" onError={handleMediaError} src={payload.url} />
          ) : null}
          {payload?.type === "url" && payload.document.kind === "pdf" && !mediaError ? <PdfPreview key={payload.url} onError={handleMediaError} url={payload.url} /> : null}
          {mediaError ? (
            <div className="max-w-[360px] text-center" role="alert">
              <span aria-hidden="true" className="mb-3.5 block text-[32px] text-file-pdf">!</span>
              <h2 className="m-0 text-lg font-semibold text-text-primary">无法显示预览</h2>
              <p className="mt-2 mb-0 leading-relaxed text-text-secondary">{mediaError}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                {downloadHref ? <Button asChild size="sm"><a className="no-underline" download href={downloadHref}>下载文件</a></Button> : null}
                <Button onClick={refresh} size="sm" type="button" variant="outline">重新获取链接</Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <AlertDialog open={restoreTarget !== null} onOpenChange={(open) => { if (!open) setRestoreTarget(null); }}>
        <AlertDialogContent className="border-border-default bg-surface-elevated">
          <AlertDialogHeader>
            <AlertDialogTitle>确认恢复历史版本？</AlertDialogTitle>
            <AlertDialogDescription>{restoreTarget ? `确认将 v${restoreTarget.versionNumber} 恢复为新的当前版本？历史版本不会被覆盖。` : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction disabled={isRestoring} onClick={() => { if (restoreTarget) void restoreVersion(restoreTarget); }}>确认恢复</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
