"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { MarkdownContent } from "@/components/workspace/markdown-content";

type EditorDocument = { id: string; name: string; sizeBytes: number; updatedAt: string };
type EditorVersion = { id: string; versionNumber: number; createdAt: string };
type EditorState = { document: EditorDocument; version: EditorVersion | null; content: string };
type ConflictRemote = { versionId: string | null; versionNumber: number; updatedAt: string; versionCreatedAt: string | null };

export function EditorView({ documentId }: { documentId?: string }) {
  const router = useRouter();
  const [editorDocument, setEditorDocument] = useState<EditorDocument | null>(null);
  const [version, setVersion] = useState<EditorVersion | null>(null);
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [expectedVersionNumber, setExpectedVersionNumber] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConflictRemote | null>(null);
  const [loadToken, setLoadToken] = useState(0);

  const isDirty = content !== savedContent;
  const downloadHref = documentId ? `/api/documents/${encodeURIComponent(documentId)}/download` : null;

  useEffect(() => {
    if (!documentId) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    void (async () => {
      setIsLoading(true);
      setError(null);
      setConflict(null);
      setSaveMessage(null);
      try {
        const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/edit`, { cache: "no-store", signal: controller.signal });
        const data = await response.json().catch(() => ({ error: "无法加载文档" })) as EditorState & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "无法加载文档");
        if (cancelled) return;
        setEditorDocument(data.document);
        setVersion(data.version);
        setContent(data.content);
        setSavedContent(data.content);
        setExpectedVersionNumber(data.version?.versionNumber ?? 0);
      } catch (loadError) {
        if (cancelled || (loadError instanceof DOMException && loadError.name === "AbortError")) return;
        setEditorDocument(null);
        setVersion(null);
        setError(loadError instanceof Error ? loadError.message : "无法加载文档");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [documentId, loadToken]);

  async function save() {
    if (!documentId || isSaving) return;
    setIsSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/save`, {
        body: JSON.stringify({ content, expectedVersionNumber }),
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const data = await response.json().catch(() => ({ error: "保存失败，文档未被修改" })) as { error?: string; remote?: ConflictRemote; document?: EditorDocument; version?: EditorVersion };
      if (response.status === 409) {
        setConflict(data.remote ?? null);
        return;
      }
      if (!response.ok || !data.document || !data.version) throw new Error(data.error ?? "保存失败，文档未被修改");
      setEditorDocument(data.document);
      setVersion(data.version);
      setSavedContent(content);
      setExpectedVersionNumber(data.version.versionNumber);
      setConflict(null);
      setSaveMessage(`已保存为 v${data.version.versionNumber}`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "保存失败，文档未被修改");
    } finally {
      setIsSaving(false);
    }
  }

  const reloadRemote = useCallback(() => setLoadToken((token) => token + 1), []);

  function keepLocalCopy() {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.download = `local-copy-${editorDocument?.name ?? "document.md"}`;
    anchor.href = url;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setSaveMessage("已下载本地副本，可重新加载远端后继续编辑。");
  }

  async function createNewDocument() {
    const name = window.prompt("新 Markdown 文档名称");
    if (!name) return;
    const response = await fetch("/api/metadata/documents", {
      body: JSON.stringify({ kind: "markdown", mimeType: "text/markdown", name, parentId: null }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    const payload = await response.json().catch(() => ({ error: "创建失败" })) as { document?: { id: string }; error?: string };
    if (!response.ok || !payload.document) {
      setError(payload.error ?? "创建失败");
      return;
    }
    router.push(`/editor?documentId=${encodeURIComponent(payload.document.id)}`);
  }

  return (
    <section aria-label="Markdown 编辑器" className="panel editor-layout">
      <article className="editor-pane">
        <header className="editor-toolbar">
          <span>{editorDocument?.name ?? "未选择文档"}</span>
          {editorDocument ? <span className="editor-state">{isSaving ? "正在保存…" : isDirty ? "有未保存更改" : "已保存"}</span> : null}
          {documentId && editorDocument ? <Link className="button" href={`/preview?documentId=${encodeURIComponent(documentId)}`}>历史版本</Link> : <button className="button" disabled type="button">历史版本</button>}
          {documentId && editorDocument && downloadHref ? <a className="button" download href={downloadHref}>导出 Markdown</a> : null}
          {editorDocument ? <button className="button primary editor-save" disabled={isSaving || !isDirty} onClick={() => void save()} type="button">{isSaving ? "保存中…" : "保存"}</button> : null}
        </header>
        {!documentId ? (
          <div className="editor-empty">
            <span aria-hidden="true">MD</span>
            <h1>Markdown 编辑器</h1>
            <p>新建或从文件库选择 Markdown 文档后，可在此编辑并显式保存。</p>
            <div className="editor-empty-actions">
              <button className="button primary" onClick={() => void createNewDocument()} type="button">新建 Markdown 文档</button>
              <Link className="button" href="/files">前往文件库</Link>
            </div>
            {error ? <p className="login-error" role="alert">{error}</p> : null}
          </div>
        ) : null}
        {documentId && isLoading && !editorDocument ? <div className="editor-empty"><p role="status">正在加载文档…</p></div> : null}
        {documentId && error && !editorDocument ? (
          <div className="editor-empty">
            <h1>无法打开文档</h1>
            <p role="alert">{error}</p>
            <div className="editor-empty-actions"><button className="button" onClick={reloadRemote} type="button">重新加载</button><Link className="button" href="/files">返回文件库</Link></div>
          </div>
        ) : null}
        {documentId && editorDocument ? (
          <>
            {conflict ? (
              <div className="editor-conflict" role="alert">
                <strong>保存被拒绝：版本冲突</strong>
                <p>远端已是 v{conflict.versionNumber}（修改时间 {new Date(conflict.updatedAt).toLocaleString("zh-CN")}），本地基于更早版本，未覆盖远端内容。</p>
                <div className="editor-conflict-actions">
                  <button className="button primary" onClick={reloadRemote} type="button">重新加载远端</button>
                  <button className="button" onClick={keepLocalCopy} type="button">保留本地副本</button>
                </div>
              </div>
            ) : null}
            {error ? <div className="editor-banner error" role="alert">{error}</div> : null}
            {saveMessage ? <div className="editor-banner success" role="status">{saveMessage}</div> : null}
            <textarea aria-label="Markdown 编辑器" className="editor-textarea" onChange={(event) => setContent(event.target.value)} spellCheck={false} value={content} />
          </>
        ) : null}
      </article>
      <article className="editor-pane">
        <header className="editor-toolbar">
          <span>预览</span>
          <kbd>{version ? `v${version.versionNumber}` : "实时预览"}</kbd>
        </header>
        {editorDocument ? (
          <div className="editor-preview preview-markdown">
            <MarkdownContent content={content} />
          </div>
        ) : (
          <div className="preview-empty">
            <h2>预览将在这里显示</h2>
            <p>编辑 Markdown 时，右侧会实时渲染普通文本、代码块与表格。</p>
          </div>
        )}
      </article>
    </section>
  );
}
