"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { PdfPreview } from "@/components/workspace/pdf-preview";

type PreviewBreadcrumb = { id: string; name: string };
type DocumentMetadata = { id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; updatedAt: string };
type VersionMetadata = { id: string; versionNumber: number; sizeBytes: number; createdAt: string };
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
  const [payload, setPayload] = useState<PreviewPayload | null>(null);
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
        const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/preview${query}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json().catch(() => ({ error: "无法加载预览" })) as { error?: string };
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
              <ReactMarkdown rehypePlugins={[rehypeHighlight]} remarkPlugins={[remarkGfm]}>{payload.content}</ReactMarkdown>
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
