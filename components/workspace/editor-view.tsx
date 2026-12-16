"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileTypeIcon } from "@/components/workspace/file-type-icon";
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
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newDocumentName, setNewDocumentName] = useState("");
  const [newDocumentError, setNewDocumentError] = useState<string | null>(null);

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

  async function submitNewDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newDocumentName.trim();
    if (!name) { setNewDocumentError("文档名称不能为空。"); return; }
    setNewDocumentError(null);
    setIsCreateDialogOpen(false);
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
    <section aria-label="Markdown 编辑器" className="grid min-h-[calc(100vh-56px)] grid-cols-1 overflow-hidden border-x-0 border-t-0 border-b-0 bg-surface md:grid-cols-2">
      <article className="min-w-0">
        <header className="flex min-h-14 flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-2 text-text-primary md:h-14 md:flex-nowrap md:px-[18px] md:py-0">
          <span className="min-w-0 truncate font-semibold">{editorDocument?.name ?? "未选择文档"}</span>
          {editorDocument ? <span className="text-xs text-text-secondary">{isSaving ? "正在保存…" : isDirty ? "有未保存更改" : "已保存"}</span> : null}
          {documentId && editorDocument ? (
            <Button asChild size="sm" variant="outline">
              <Link className="no-underline" href={`/preview?documentId=${encodeURIComponent(documentId)}`}>历史版本</Link>
            </Button>
          ) : (
            <Button disabled size="sm" variant="outline">历史版本</Button>
          )}
          {documentId && editorDocument && downloadHref ? (
            <Button asChild size="sm" variant="outline">
              <a className="no-underline" download href={downloadHref}>导出 Markdown</a>
            </Button>
          ) : null}
          {editorDocument ? (
            <Button className="editor-save ml-auto font-semibold" disabled={isSaving || !isDirty} onClick={() => void save()} size="sm" type="button">
              {isSaving ? "保存中…" : "保存"}
            </Button>
          ) : null}
        </header>
        {!documentId ? (
          <div className="grid min-h-[450px] place-content-center px-10 py-10 font-mono text-text-secondary">
            <FileTypeIcon className="mb-4" kind="markdown" size={32} />
            <h1 className="m-0 text-lg font-semibold text-text-primary">Markdown 编辑器</h1>
            <p className="mt-2 mb-0 leading-relaxed text-text-secondary">新建或从文件库选择 Markdown 文档后，可在此编辑并显式保存。</p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button onClick={() => { setNewDocumentName(""); setNewDocumentError(null); setIsCreateDialogOpen(true); }} type="button">新建 Markdown 文档</Button>
              <Button asChild variant="outline">
                <Link className="no-underline" href="/files">前往文件库</Link>
              </Button>
            </div>
            {error ? <Alert className="mt-4 w-auto" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
          </div>
        ) : null}
        {documentId && isLoading && !editorDocument ? <div className="grid min-h-[450px] place-content-center p-10 font-mono text-text-secondary"><p role="status">正在加载文档…</p></div> : null}
        {documentId && error && !editorDocument ? (
          <div className="grid min-h-[450px] place-content-center p-10 font-mono text-text-secondary">
            <h1 className="m-0 text-lg font-semibold text-text-primary">无法打开文档</h1>
            <p className="mt-2 mb-0 leading-relaxed text-text-secondary" role="alert">{error}</p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button onClick={reloadRemote} type="button" variant="outline">重新加载</Button>
              <Button asChild variant="outline">
                <Link className="no-underline" href="/files">返回文件库</Link>
              </Button>
            </div>
          </div>
        ) : null}
        {documentId && editorDocument ? (
          <>
            {conflict ? (
              <Alert className="editor-conflict rounded-none border-x-0 border-t-0 border-b-border-subtle bg-warning-background text-warning">
                <AlertTitle className="font-semibold text-warning">保存被拒绝：版本冲突</AlertTitle>
                <AlertDescription className="text-text-secondary">
                  远端已是 v{conflict.versionNumber}（修改时间 {new Date(conflict.updatedAt).toLocaleString("zh-CN")}），本地基于更早版本，未覆盖远端内容。
                </AlertDescription>
                <div className="col-start-2 flex flex-wrap gap-2.5 pt-2">
                  <Button onClick={reloadRemote} size="sm" type="button">重新加载远端</Button>
                  <Button onClick={keepLocalCopy} size="sm" type="button" variant="outline">保留本地副本</Button>
                </div>
              </Alert>
            ) : null}
            {error ? (
              <Alert className="editor-banner error rounded-none border-x-0 border-t-0 border-b-border-subtle bg-error-background text-error" variant="destructive">
                <AlertDescription className="text-error">{error}</AlertDescription>
              </Alert>
            ) : null}
            {saveMessage ? (
              <Alert className="editor-banner success rounded-none border-x-0 border-t-0 border-b-border-subtle bg-success-background text-success" role="status">
                <AlertDescription className="text-success">{saveMessage}</AlertDescription>
              </Alert>
            ) : null}
            <textarea aria-label="Markdown 编辑器" className="editor-textarea" onChange={(event) => setContent(event.target.value)} spellCheck={false} value={content} />
          </>
        ) : null}
      </article>
      <article className="min-w-0 border-t border-border-default md:border-t-0 md:border-l">
        <header className="flex h-14 items-center gap-2.5 border-b border-border-subtle px-[18px] text-text-primary">
          <span className="font-semibold">预览</span>
          <Badge className="font-mono text-xs font-normal text-text-secondary" variant="outline">{version ? `v${version.versionNumber}` : "实时预览"}</Badge>
        </header>
        {editorDocument ? (
          <div className="preview-markdown editor-preview max-h-[calc(100vh-112px)] w-auto overflow-y-auto px-7 pt-6 pb-12">
            <MarkdownContent content={content} />
          </div>
        ) : (
          <div className="grid min-h-[450px] place-content-center p-10 text-text-secondary">
            <h2 className="m-0 text-lg font-semibold text-text-primary">预览将在这里显示</h2>
            <p className="mt-2 mb-0 leading-relaxed text-text-secondary">编辑 Markdown 时，右侧会实时渲染普通文本、代码块与表格。</p>
          </div>
        )}
      </article>

      <Dialog open={isCreateDialogOpen} onOpenChange={(open) => { setIsCreateDialogOpen(open); if (!open) setNewDocumentError(null); }}>
        <DialogContent className="border-border-default bg-surface-elevated sm:max-w-[420px]">
          <form onSubmit={(event) => void submitNewDocument(event)}>
            <DialogHeader>
              <DialogTitle>新建 Markdown 文档</DialogTitle>
              <DialogDescription>输入文档名称，创建后将自动进入编辑器。</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2 py-4">
              <Label htmlFor="new-document-name">文档名称</Label>
              <Input id="new-document-name" autoFocus onChange={(event) => { setNewDocumentName(event.target.value); if (newDocumentError) setNewDocumentError(null); }} placeholder="例如：会议记录.md" value={newDocumentName} />
              {newDocumentError ? <p className="m-0 text-xs text-error" role="alert">{newDocumentError}</p> : null}
            </div>
            <DialogFooter>
              <Button onClick={() => setIsCreateDialogOpen(false)} type="button" variant="outline">取消</Button>
              <Button type="submit">创建</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
