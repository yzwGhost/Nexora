"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Download, RefreshCw, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FileTypeIcon } from "@/components/workspace/file-type-icon";
import { MarkdownContent } from "@/components/workspace/markdown-content";
import { PdfPreview } from "@/components/workspace/pdf-preview";
import { cn } from "@/lib/utils";

type PreviewPayload = {
  document: { id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; updatedAt: string };
  breadcrumbs: Array<{ id: string; name: string }>;
} & ({ type: "markdown"; content: string } | { type: "url"; url: string; expiresAt: string });

type EditorDocument = { id: string; name: string; sizeBytes: number; updatedAt: string };
type EditorState = { document: EditorDocument; content: string };

const REFRESH_MARGIN_MS = 30_000;
const AUTOSAVE_DELAY_MS = 650;

function formatSize(sizeBytes: number) {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function typeLabel(document: PreviewPayload["document"]) {
  return document.kind === "pdf" ? "PDF" : document.kind === "image" ? document.mimeType.replace("image/", "").toUpperCase() : "Markdown";
}

export function PreviewDialog({
  documentId,
  initialMode = "preview",
  onClose,
}: Readonly<{ documentId: string | null; initialMode?: "preview" | "edit"; onClose: () => void }>) {
  const [mode, setMode] = useState<"preview" | "edit">(initialMode);
  const [payload, setPayload] = useState<PreviewPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(documentId) && initialMode === "preview");
  const [isModeSwitching, setIsModeSwitching] = useState(false);
  const [switchNotice, setSwitchNotice] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [editDocument, setEditDocument] = useState<EditorDocument | null>(null);
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [editLoading, setEditLoading] = useState(initialMode === "edit");
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const activeSaveRef = useRef<Promise<boolean> | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const editorTextareaRef = useRef<HTMLTextAreaElement>(null);
  const previewPaneRef = useRef<HTMLDivElement>(null);
  const scrollSyncRef = useRef<"editor" | "preview" | null>(null);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    if (!documentId || mode !== "preview") return undefined;
    let cancelled = false;
    const controller = new AbortController();
    void (async () => {
      setIsLoading(true);
      setMediaError(null);
      try {
        const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/preview`, { cache: "no-store", signal: controller.signal });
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
  }, [documentId, mode, reloadToken]);

  useEffect(() => {
    if (!payload || payload.type !== "url") return undefined;
    const millisecondsUntilRefresh = new Date(payload.expiresAt).getTime() - Date.now() - REFRESH_MARGIN_MS;
    const timer = window.setTimeout(refresh, Math.max(1000, millisecondsUntilRefresh));
    return () => window.clearTimeout(timer);
  }, [payload, refresh]);

  useEffect(() => {
    if (!documentId || mode !== "edit") return undefined;
    let cancelled = false;
    const controller = new AbortController();
    void (async () => {
      setEditLoading(true);
      setEditError(null);
      setEditDocument(null);
      try {
        const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/edit`, { cache: "no-store", signal: controller.signal });
        const data = await response.json().catch(() => ({ error: "无法加载文档" })) as EditorState & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "无法加载文档");
        if (cancelled) return;
        setEditDocument(data.document);
        setContent(data.content);
        setSavedContent(data.content);
      } catch (loadError) {
        if (cancelled || (loadError instanceof DOMException && loadError.name === "AbortError")) return;
        setEditDocument(null);
        setEditError(loadError instanceof Error ? loadError.message : "无法加载文档");
      } finally {
        if (!cancelled) setEditLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [documentId, mode]);

  const persist = useCallback(async function saveToServer(value: string) {
    if (!documentId) return true;
    const previousSave = activeSaveRef.current;
    if (previousSave) await previousSave;
    const run = (async () => {
      setIsSaving(true);
      setEditError(null);
      try {
        const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/save`, {
          body: JSON.stringify({ content: value }),
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        const data = await response.json().catch(() => ({ error: "自动保存失败" })) as { error?: string; document?: EditorDocument };
        if (!response.ok || !data.document) throw new Error(data.error ?? "自动保存失败");
        setEditDocument(data.document);
        setSavedContent(value);
        return true;
      } catch (saveError) {
        setEditError(saveError instanceof Error ? saveError.message : "自动保存失败");
        return false;
      } finally {
        setIsSaving(false);
        setSwitchNotice(null);
      }
    })();
    activeSaveRef.current = run;
    try {
      return await run;
    } finally {
      if (activeSaveRef.current === run) activeSaveRef.current = null;
    }
  }, [documentId]);

  useEffect(() => {
    if (mode !== "edit" || !documentId || !editDocument || content === savedContent) return undefined;
    const timeout = window.setTimeout(() => { void persist(content); }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [content, editDocument, mode, persist, savedContent, documentId]);

  const handleMediaError = useCallback(() => {
    if (payload?.type === "url" && !isLoading && Date.now() >= new Date(payload.expiresAt).getTime() - 60_000) {
      refresh();
      return;
    }
    setMediaError("预览加载失败，请重新获取链接或下载文件。");
  }, [isLoading, payload, refresh]);

  function showSaveNotice() {
    setSwitchNotice("保存中，请稍等…");
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setSwitchNotice(null);
      noticeTimerRef.current = null;
    }, 2500);
  }

  function handleModeSwitch(nextMode: "preview" | "edit") {
    if (nextMode === mode || isModeSwitching) return;
    if (mode === "edit" && nextMode === "preview" && (isSaving || content !== savedContent)) {
      showSaveNotice();
      if (content !== savedContent) void persist(content);
      return;
    }
    setIsModeSwitching(true);
    try {
      setMode(nextMode);
    } finally {
      setIsModeSwitching(false);
    }
  }

  async function handleClose() {
    if (mode === "edit" && content !== savedContent) {
      await persist(content);
    }
    onClose();
  }

  const downloadHref = documentId ? `/api/documents/${encodeURIComponent(documentId)}/download` : null;
  const location = payload ? (payload.breadcrumbs.length ? payload.breadcrumbs.map((crumb) => crumb.name).join(" / ") : "全部文件") : "—";
  const isMarkdown = mode === "edit" || payload?.document.kind === "markdown";
  function handleEditScroll(source: "editor" | "preview") {
    const editor = editorTextareaRef.current;
    const preview = previewPaneRef.current;
    if (!editor || !preview) return;
    if (scrollSyncRef.current && scrollSyncRef.current !== source) {
      scrollSyncRef.current = null;
      return;
    }
    const sourceElement = source === "editor" ? editor : preview;
    const targetElement = source === "editor" ? preview : editor;
    const sourceMax = sourceElement.scrollHeight - sourceElement.clientHeight;
    const targetMax = targetElement.scrollHeight - targetElement.clientHeight;
    if (sourceMax <= 0 || targetMax <= 0) return;
    const ratio = Math.min(1, Math.max(0, sourceElement.scrollTop / sourceMax));
    scrollSyncRef.current = source;
    targetElement.scrollTop = ratio * targetMax;
    window.requestAnimationFrame(() => {
      if (scrollSyncRef.current === source) scrollSyncRef.current = null;
    });
  }

  const isDirty = content !== savedContent;

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);
  const statusLabel = isSaving ? "正在保存…" : editError ? "自动保存失败" : isDirty ? "正在编辑…" : "已自动保存";

  return (
    <Dialog open={Boolean(documentId)} onOpenChange={(open) => { if (!open) void handleClose(); }}>
      <DialogContent
        className={cn(
          "preview-drawer fixed inset-y-0 top-0 right-0 left-auto flex h-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-l-[20px] rounded-r-none border-y-0 border-r-0 border-l border-border-default bg-surface-elevated p-0 shadow-[-24px_0_80px_rgba(0,0,0,0.55)] sm:max-w-none",
          mode === "edit" ? "w-[min(1200px,100vw)]" : "w-[min(1000px,100vw)]",
        )}
        showCloseButton={false}
      >
        <header className="flex min-h-[68px] flex-wrap items-center gap-3 border-b border-border-default bg-surface px-5 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <FileTypeIcon kind={payload?.document.kind ?? "file"} size={22} />
            <h2 className="m-0 min-w-0 truncate text-base font-semibold text-text-primary">{payload?.document.name ?? editDocument?.name ?? "文件预览"}</h2>
            {payload ? <Badge variant="outline">{typeLabel(payload.document)}</Badge> : null}
            {mode === "edit" ? <span className="text-xs text-text-secondary">{statusLabel}</span> : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {isMarkdown ? (
              <div aria-label="文件模式" className="inline-flex items-center gap-0.5 rounded-lg border border-border-default bg-background p-0.5" role="tablist">
                <button
                  aria-selected={mode === "preview"}
                  className={cn("inline-flex h-7 items-center rounded-md px-3 text-xs transition-colors", mode === "preview" ? "bg-surface-active text-text-primary" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary")}
                  onClick={() => handleModeSwitch("preview")}
                  role="tab"
                  type="button"
                >
                  预览
                </button>
                <button
                  aria-selected={mode === "edit"}
                  className={cn("inline-flex h-7 items-center rounded-md px-3 text-xs transition-colors", mode === "edit" ? "bg-surface-active text-text-primary" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary")}
                  onClick={() => handleModeSwitch("edit")}
                  role="tab"
                  type="button"
                >
                  编辑
                </button>
              </div>
            ) : null}
            {mode === "preview" && payload?.type === "url" ? (
              <Button disabled={isLoading} onClick={refresh} size="sm" type="button" variant="outline">
                <RefreshCw aria-hidden="true" />
                {isLoading ? "正在刷新…" : "刷新"}
              </Button>
            ) : null}
            {downloadHref ? (
              <Button asChild size="sm" variant="outline">
                <a className="no-underline" download href={downloadHref}>
                  <Download aria-hidden="true" />
                  下载
                </a>
              </Button>
            ) : null}
            <Button aria-label="关闭预览" onClick={() => void handleClose()} size="icon" type="button" variant="ghost">
              <X aria-hidden="true" />
            </Button>
          </div>
        </header>

        {switchNotice ? (
          <div className="pointer-events-none absolute top-[76px] left-1/2 z-40 -translate-x-1/2 rounded-full border border-border-default bg-surface-overlay px-4 py-2 text-xs text-text-primary shadow-lg" role="status" aria-live="polite">
            {switchNotice}
          </div>
        ) : null}

        {mode === "edit" ? (
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <div className="flex min-h-0 flex-1 flex-col border-b border-border-subtle md:border-r md:border-b-0">
              <div className="flex h-11 shrink-0 items-center border-b border-border-subtle px-4 text-xs text-text-secondary">Markdown 源码</div>
              {editLoading ? <p className="p-6 text-sm text-text-secondary" role="status">正在加载文档…</p> : null}
              {editError && !editDocument ? (
                <div className="grid flex-1 place-items-center p-6 text-center text-sm text-text-secondary" role="alert">{editError}</div>
              ) : null}
              {editDocument ? (
                <textarea
                  aria-label="Markdown 编辑器"
                  className="editor-textarea min-h-0 w-full flex-1 resize-none border-0 bg-background p-5"
                  onBlur={() => { if (isDirty) void persist(content); }}
                  onChange={(event) => setContent(event.target.value)}
                  onScroll={() => handleEditScroll("editor")}
                  ref={editorTextareaRef}
                  spellCheck={false}
                  value={content}
                />
              ) : null}
            </div>
            <div className="flex min-h-0 flex-1 flex-col bg-background">
              <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border-subtle px-4">
                <span className="text-xs font-semibold text-text-primary">实时预览</span>
                <Badge className="font-mono text-[10px] font-normal text-text-secondary" variant="outline">实时预览</Badge>
              </div>
              {editDocument ? (
                <div className="preview-markdown editor-preview min-h-0 flex-1 overflow-y-auto px-6 py-5" onScroll={() => handleEditScroll("preview")} ref={previewPaneRef}>
                  <MarkdownContent content={content} />
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <div className={cn("min-w-0 flex-1 overflow-y-auto bg-background p-6 sm:p-8", payload?.type === "markdown" ? "content-start" : "grid place-items-center")}>
              {isLoading && !payload && !error ? <p className="m-0 text-text-secondary" role="status">正在加载预览…</p> : null}
              {error ? (
                <div className="max-w-[360px] text-center" role="alert">
                  <span aria-hidden="true" className="mb-3.5 block text-[32px] text-file-pdf">!</span>
                  <h3 className="m-0 text-lg font-semibold text-text-primary">无法加载预览</h3>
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
                  <h3 className="m-0 text-lg font-semibold text-text-primary">无法显示预览</h3>
                  <p className="mt-2 mb-0 leading-relaxed text-text-secondary">{mediaError}</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    {downloadHref ? <Button asChild size="sm"><a className="no-underline" download href={downloadHref}>下载文件</a></Button> : null}
                    <Button onClick={refresh} size="sm" type="button" variant="outline">重新获取链接</Button>
                  </div>
                </div>
              ) : null}
            </div>

            <aside className="hidden w-[240px] shrink-0 flex-col gap-4 border-l border-border-subtle bg-surface p-5 lg:flex">
              <div>
                <h3 className="m-0 mb-2 text-xs font-semibold tracking-[0.4px] text-text-secondary">文件信息</h3>
                <dl className="m-0 border-t border-border-subtle text-xs">
                  <div className="flex justify-between gap-3 border-b border-border-subtle py-2.5"><dt className="text-text-muted">类型</dt><dd className="m-0 text-right text-text-primary">{payload ? typeLabel(payload.document) : "—"}</dd></div>
                  <div className="flex justify-between gap-3 border-b border-border-subtle py-2.5"><dt className="text-text-muted">所在位置</dt><dd className="m-0 text-right text-text-primary">{location}</dd></div>
                  <div className="flex justify-between gap-3 border-b border-border-subtle py-2.5"><dt className="text-text-muted">文件大小</dt><dd className="m-0 text-right text-text-primary">{payload ? formatSize(payload.document.sizeBytes) : "—"}</dd></div>
                  <div className="flex justify-between gap-3 border-b border-border-subtle py-2.5"><dt className="text-text-muted">更新时间</dt><dd className="m-0 text-right text-text-primary">{payload ? new Date(payload.document.updatedAt).toLocaleString("zh-CN") : "—"}</dd></div>
                  <div className="flex justify-between gap-3 border-b border-border-subtle py-2.5"><dt className="text-text-muted">存储状态</dt><dd className="m-0 text-text-primary">{payload ? "已连接" : isLoading ? "加载中" : "等待加载"}</dd></div>
                </dl>
              </div>
              <p className="mt-auto mb-0 rounded-[10px] border border-dashed border-border-default p-3 text-[11px] leading-relaxed text-text-muted">
                点击遮罩、右上角关闭按钮或按 Esc 关闭预览，并停留在文件库当前位置。
              </p>
            </aside>
          </div>
        )}

        {isModeSwitching || isLoading || editLoading ? (
          <div className="absolute inset-x-0 top-[68px] bottom-0 z-30 grid place-items-center bg-background" role="status" aria-live="polite">
            <div className="flex flex-col items-center gap-2.5 rounded-xl border border-border-default bg-surface-elevated/95 px-6 py-4 text-sm text-text-secondary shadow-lg">
              <Image alt="" height={56} loading="eager" src="/brand/nexora-loader.svg" unoptimized width={56} />
              <span>{isModeSwitching ? "正在切换模式…" : mode === "edit" ? "正在加载文档…" : "正在加载预览…"}</span>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
