"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { MarkdownContent } from "@/components/workspace/markdown-content";
import { PdfPreview } from "@/components/workspace/pdf-preview";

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
    if (!window.confirm(`确认将 v${version.versionNumber} 恢复为新的当前版本？历史版本不会被覆盖。`)) return;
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
    <section aria-label="文件预览" className="panel preview-layout">
      <aside className="preview-details">
        <span className={`asset-type asset-type--${payload?.document.kind ?? "unknown"}`}>{categoryLabel}</span>
        <h1>{payload?.document.name ?? "尚未选择文件"}</h1>
        <p>{description}</p>
        <dl>
          <div>
            <dt>所在位置</dt>
            <dd>{payload ? (payload.breadcrumbs.length ? payload.breadcrumbs.map((crumb) => crumb.name).join(" / ") : "全部文件") : "—"}</dd>
          </div>
          <div>
            <dt>文件版本</dt>
            <dd>{payload ? `v${payload.version.versionNumber}` : "—"}</dd>
          </div>
          <div>
            <dt>文件大小</dt>
            <dd>{payload ? formatSize(payload.document.sizeBytes) : "—"}</dd>
          </div>
          <div>
            <dt>存储状态</dt>
            <dd>{payload ? "已连接" : isLoading ? "加载中" : "等待选择"}</dd>
          </div>
        </dl>
        {documentId ? (
          <section aria-label="版本历史" className="version-history">
            <h2>版本历史</h2>
            {versions.length === 0 ? <p className="version-empty">暂无版本记录</p> : (
              <ol>
                {versions.map((version) => (
                  <li className={version.isCurrent ? "current" : undefined} key={version.id}>
                    <div className="version-heading">
                      <strong>v{version.versionNumber}</strong>
                      {version.isCurrent ? <span className="version-badge">当前</span> : null}
                    </div>
                    <time dateTime={version.createdAt}>{new Date(version.createdAt).toLocaleString("zh-CN")}</time>
                    <span>{formatSize(version.sizeBytes)}</span>
                    <div className="version-actions">
                      <Link href={`/preview?documentId=${encodeURIComponent(documentId)}&versionId=${encodeURIComponent(version.id)}`}>查看</Link>
                      {!version.isCurrent ? <button disabled={isRestoring} onClick={() => void restoreVersion(version)} type="button">恢复</button> : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {versionError ? <p className="version-error" role="alert">{versionError}</p> : null}
          </section>
        ) : null}
        {!documentId ? <p><Link href="/files">前往文件库选择文件</Link></p> : null}
      </aside>
      <div className="preview-main">
        <header className="preview-toolbar">
          <span>{payload?.document.name ?? "文件预览"}</span>
          {payload?.type === "url" ? <button className="button" disabled={isLoading} onClick={refresh} type="button">{isLoading ? "正在刷新…" : "刷新链接"}</button> : null}
          {downloadHref ? <a className="button primary" download href={downloadHref}>下载</a> : <button className="button" disabled type="button">下载</button>}
        </header>
        <div className={`preview-stage${payload?.type === "markdown" ? " preview-stage--document" : ""}`}>
          {!documentId ? (
            <div className="preview-placeholder">
              <span aria-hidden="true">▧</span>
              <h2>选择一个文件以预览</h2>
              <p>图片和 PDF 会保持原始色彩，不应用深色模式反色。</p>
            </div>
          ) : null}
          {documentId && isLoading && !payload && !error ? <p className="preview-status" role="status">正在加载预览…</p> : null}
          {error ? (
            <div className="preview-placeholder" role="alert">
              <span aria-hidden="true">!</span>
              <h2>无法加载预览</h2>
              <p>{error}</p>
              <div className="preview-actions">
                {downloadHref ? <a className="button primary" download href={downloadHref}>下载文件</a> : null}
                <button className="button" onClick={refresh} type="button">重新加载</button>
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
            <div className="preview-placeholder" role="alert">
              <span aria-hidden="true">!</span>
              <h2>无法显示预览</h2>
              <p>{mediaError}</p>
              <div className="preview-actions">
                {downloadHref ? <a className="button primary" download href={downloadHref}>下载文件</a> : null}
                <button className="button" onClick={refresh} type="button">重新获取链接</button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
