"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

function typeLabel(document: PreviewPayload["document"]) {
  return document.kind === "pdf" ? "PDF" : document.kind === "image" ? document.mimeType.replace("image/", "").toUpperCase() : "Markdown";
}

export function DocumentView({
  documentId,
  initialMode = "preview",
}: Readonly<{ documentId: string; initialMode?: "preview" | "edit" }>) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromFolderId = searchParams.get("from");
  const [mode, setMode] = useState<"preview" | "edit">(initialMode);
  const [payload, setPayload] = useState<PreviewPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(initialMode === "preview");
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

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const downloadHref = `/api/documents/${encodeURIComponent(documentId)}/download`;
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
  const statusLabel = isSaving ? "正在保存…" : editError ? "自动保存失败" : isDirty ? "正在编辑…" : "已自动保存";

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(fromFolderId ? `/files?folderId=${encodeURIComponent(fromFolderId)}` : "/files");
  }

  return (
    <section className="document-view" aria-label="文件">
      <header className="document-view-header">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Button aria-label="返回上一级" className="size-8 shrink-0" onClick={handleBack} size="icon" type="button" variant="ghost">
            <ArrowLeft aria-hidden="true" />
          </Button>
          <FileTypeIcon kind={payload?.document.kind ?? "file"} size={20} />
          <h1 className="m-0 min-w-0 truncate text-[15px] font-semibold text-text-primary">{payload?.document.name ?? editDocument?.name ?? "文件"}</h1>
          {payload ? <Badge variant="outline">{typeLabel(payload.document)}</Badge> : null}
          {mode === "edit" ? <span className="shrink-0 text-xs text-text-secondary">{statusLabel}</span> : null}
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
          <Button asChild size="sm" variant="outline">
            <a className="no-underline" download href={downloadHref}>
              <Download aria-hidden="true" />
              下载
            </a>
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
                <h2 className="m-0 text-lg font-semibold text-text-primary">无法加载预览</h2>
                <p className="mt-2 mb-0 leading-relaxed text-text-secondary">{error}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  <Button asChild size="sm"><a className="no-underline" download href={downloadHref}>下载文件</a></Button>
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
                  <Button asChild size="sm"><a className="no-underline" download href={downloadHref}>下载文件</a></Button>
                  <Button onClick={refresh} size="sm" type="button" variant="outline">重新获取链接</Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {isModeSwitching || isLoading || editLoading ? (
        <div className="absolute inset-x-0 bottom-0 z-30 grid place-items-center bg-background/85" style={{ top: 64 }} role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-2.5 rounded-xl border border-border-default bg-surface-elevated/95 px-6 py-4 text-sm text-text-secondary shadow-lg">
            <Image alt="" height={56} loading="eager" src="/brand/nexora-loader.svg" unoptimized width={56} />
            <span>{isLoading ? "正在加载预览…" : editLoading ? "正在加载文档…" : "正在切换模式…"}</span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
