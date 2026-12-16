"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { FilePlus2, Folder, FolderPlus, RotateCcw, Search, Upload, X } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileTypeIcon } from "@/components/workspace/file-type-icon";
import { cn } from "@/lib/utils";

type Folder = { id: string; name: string; parentId: string | null; children?: Folder[] };
type Document = { id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; updatedAt: string };
type Contents = { breadcrumbs: Array<{ id: string; name: string }>; folders: Folder[]; documents: Document[] };
type UploadState = { kind: "error" | "idle" | "success" | "uploading"; message: string; progress: number };
type UploadIntent = { credential: { key: string; token: string; uploadUrl: string }; intentId: string };
type SearchFolder = { id: string; name: string; parentId: string | null };
type SearchDocument = Document & { folderId: string | null; match: "content" | "name"; snippet?: string };
type SearchResults = { documents: SearchDocument[]; folders: SearchFolder[]; query: string };

const supportedMimeTypes = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif", "text/markdown"]);
const fallbackMimeTypes: Record<string, string> = { gif: "image/gif", jpeg: "image/jpeg", jpg: "image/jpeg", markdown: "text/markdown", md: "text/markdown", pdf: "application/pdf", png: "image/png", webp: "image/webp" };

function fileMimeType(file: File) {
  const declared = file.type.toLowerCase();
  if (supportedMimeTypes.has(declared)) return declared;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return fallbackMimeTypes[extension] ?? declared;
}

function formatSize(sizeBytes: number) {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function documentTypeLabel(document: Document) {
  return document.kind === "pdf" ? "PDF" : document.kind === "image" ? document.mimeType.replace("image/", "").toUpperCase() : "Markdown";
}

function uploadToKodo(uploadUrl: string, body: FormData, onProgress: (progress: number) => void) {
  return new Promise<{ key?: string }>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", uploadUrl);
    request.responseType = "json";
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(Math.max(1, Math.min(99, Math.round((event.loaded / event.total) * 100))));
    });
    request.addEventListener("error", () => reject(new Error("文件上传失败，请检查网络后重试。")));
    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) resolve(request.response ?? {});
      else reject(new Error("存储服务未接受该文件，请重新尝试。"));
    });
    request.send(body);
  });
}

const actionButtonClass = "h-auto px-0 text-primary hover:text-primary-hover";
const rowClass = "file-row border-border-subtle hover:bg-surface-hover";
const cellClass = "px-[18px] py-2.5 text-text-secondary";

function EmptyRow({ description, title }: Readonly<{ description: string; title: string }>) {
  return (
    <TableRow className="border-border-subtle hover:bg-transparent">
      <TableCell className="h-[240px] whitespace-normal px-[18px] text-center" colSpan={4}>
        <strong className="block text-text-primary">{title}</strong>
        <p className="mx-auto mt-1.5 max-w-[340px] text-sm leading-relaxed text-text-secondary">{description}</p>
      </TableCell>
    </TableRow>
  );
}

export function FilesView() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [tree, setTree] = useState<Folder[]>([]);
  const [contents, setContents] = useState<Contents>({ breadcrumbs: [], documents: [], folders: [] });
  const [folderId, setFolderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [upload, setUpload] = useState<UploadState>({ kind: "idle", message: "", progress: 0 });
  const [searchQuery, setSearchQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const load = useCallback(async (nextFolderId: string | null, refreshTree = false) => {
    const query = nextFolderId ? `?folderId=${encodeURIComponent(nextFolderId)}` : "?contents=1";
    const [contentsResponse, treeResponse] = await Promise.all([fetch(`/api/metadata/folders${query}`), refreshTree ? fetch("/api/metadata/tree") : Promise.resolve(null)]);
    if (!contentsResponse.ok || (treeResponse && !treeResponse.ok)) { setError("无法加载文件元数据。"); return; }
    const contentsPayload = await contentsResponse.json() as Contents;
    if (treeResponse) {
      const treePayload = await treeResponse.json() as { folders: Folder[] };
      setTree(treePayload.folders);
    }
    setContents(contentsPayload); setFolderId(nextFolderId); setError(null);
    setSearchQuery(""); setSubmittedQuery(""); setSearchResults(null);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void load(null, true); });
    return () => window.cancelAnimationFrame(frame);
  }, [load]);

  async function create(kind: "folder" | "document") {
    const name = window.prompt(kind === "folder" ? "新文件夹名称" : "新 Markdown 文档名称");
    if (!name) return;
    const response = await fetch(kind === "folder" ? "/api/metadata/folders" : "/api/metadata/documents", { body: JSON.stringify(kind === "folder" ? { name, parentId: folderId } : { kind: "markdown", mimeType: "text/markdown", name, parentId: folderId }), headers: { "Content-Type": "application/json" }, method: "POST" });
    const payload = await response.json().catch(() => ({ error: "创建失败" })) as { document?: { id: string }; error?: string };
    if (!response.ok) { setError(payload.error ?? "创建失败"); return; }
    if (kind === "document" && payload.document) { router.push(`/editor?documentId=${encodeURIComponent(payload.document.id)}`); return; }
    await load(folderId, true);
  }

  async function startUpload(file: File) {
    const mimeType = fileMimeType(file);
    if (!supportedMimeTypes.has(mimeType)) { setUpload({ kind: "error", message: "仅支持 PDF、PNG、JPG、WEBP、GIF 和 Markdown 文件。", progress: 0 }); return; }
    setPendingFile(file);
    setUpload({ kind: "uploading", message: `正在准备上传 ${file.name}…`, progress: 0 });
    try {
      const intentResponse = await fetch("/api/uploads", { body: JSON.stringify({ mimeType, name: file.name, parentId: folderId, sizeBytes: file.size }), headers: { "Content-Type": "application/json" }, method: "POST" });
      const intentPayload = await intentResponse.json().catch(() => ({ error: "无法创建上传任务" }));
      if (!intentResponse.ok) throw new Error(intentPayload.error);
      const intent = intentPayload as UploadIntent;
      const formData = new FormData();
      formData.append("token", intent.credential.token);
      formData.append("key", intent.credential.key);
      formData.append("file", new File([file], file.name, { type: mimeType }));
      setUpload({ kind: "uploading", message: `正在上传 ${file.name}…`, progress: 1 });
      const storageResult = await uploadToKodo(intent.credential.uploadUrl, formData, (progress) => setUpload({ kind: "uploading", message: `正在上传 ${file.name}…`, progress }));
      if (storageResult.key && storageResult.key !== intent.credential.key) throw new Error("存储服务返回了不匹配的文件对象。");
      const completion = await fetch("/api/uploads/complete", { body: JSON.stringify({ intentId: intent.intentId, key: intent.credential.key, sizeBytes: file.size }), headers: { "Content-Type": "application/json" }, method: "POST" });
      const completionPayload = await completion.json().catch(() => ({ error: "无法完成上传" }));
      if (!completion.ok) throw new Error(completionPayload.error);
      setPendingFile(null);
      setUpload({ kind: "success", message: `${file.name} 已上传并添加到文件库。`, progress: 100 });
      await load(folderId);
    } catch (uploadError) {
      setUpload({ kind: "error", message: uploadError instanceof Error ? uploadError.message : "文件上传失败，请重新尝试。", progress: 0 });
    }
  }

  async function rename(kind: "folders" | "documents", id: string, currentName: string) {
    const name = window.prompt("新名称", currentName); if (!name || name === currentName) return;
    const response = await fetch(`/api/metadata/${kind}/${id}`, { body: JSON.stringify({ name }), headers: { "Content-Type": "application/json" }, method: "PATCH" });
    if (!response.ok) { setError((await response.json().catch(() => ({ error: "重命名失败" }))).error); return; } await load(folderId, kind === "folders");
  }

  async function remove(kind: "folders" | "documents", id: string) {
    if (!window.confirm("确认移入回收站？")) return;
    const response = await fetch(`/api/metadata/${kind}/${id}`, { method: "DELETE" });
    if (!response.ok) { setError((await response.json().catch(() => ({ error: "删除失败" }))).error); return; } await load(folderId, kind === "folders");
  }

  async function runSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) {
      setSubmittedQuery(""); setSearchResults(null); setError(null);
      return;
    }
    setIsSearching(true);
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({ error: "搜索失败" })) as SearchResults & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "搜索失败");
      setSubmittedQuery(query);
      setSearchResults({ documents: data.documents ?? [], folders: data.folders ?? [], query });
      setError(null);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "搜索失败");
    } finally {
      setIsSearching(false);
    }
  }

  function clearSearch() {
    setSearchQuery(""); setSubmittedQuery(""); setSearchResults(null); setError(null);
  }

  const renderTree = (items: Folder[]) => items.map((folder) => (
    <li key={folder.id}>
      <Button
        className={cn("h-auto w-full justify-start px-2 py-2 text-left font-normal", folder.id === folderId ? "bg-primary-subtle text-primary hover:bg-primary-subtle hover:text-primary" : "text-text-secondary")}
        onClick={() => void load(folder.id)}
        type="button"
        variant="ghost"
      >
        {folder.name}
      </Button>
      {folder.children?.length ? <ul className="space-y-1">{renderTree(folder.children)}</ul> : null}
    </li>
  ));

  return (
    <Card className="grid min-h-[calc(100vh-56px)] grid-cols-1 gap-0 overflow-hidden rounded-none border-x-0 border-t-0 border-b-0 py-0 shadow-none md:grid-cols-[205px_minmax(0,1fr)]">
      <aside aria-label="文件夹导航" className="hidden border-r border-border-subtle p-3 md:block">
        <div className="space-y-3.5">
          <div>
            <p className="px-2 pt-2 pb-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-text-muted">空间</p>
            <Button
              className={cn("h-auto w-full justify-start px-2 py-2 text-left font-normal", !folderId ? "bg-primary-subtle text-primary hover:bg-primary-subtle hover:text-primary" : "text-text-secondary")}
              onClick={() => void load(null)}
              type="button"
              variant="ghost"
            >
              全部文件
            </Button>
          </div>
          <div>
            <p className="px-2 pt-2 pb-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-text-muted">文件夹</p>
            <ul className="space-y-1">{renderTree(tree)}</ul>
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <div className="flex min-h-14 flex-wrap items-center gap-2 border-b border-border-subtle px-[18px] py-2">
          <p aria-label="面包屑" className="mr-auto min-w-0 truncate text-text-secondary">
            文件
            {contents.breadcrumbs.map((crumb) => (
              <span key={crumb.id}>
                {" / "}
                <button className="text-inherit underline-offset-2 hover:underline" onClick={() => void load(crumb.id)} type="button">{crumb.name}</button>
              </span>
            ))}
          </p>
          <Button onClick={() => fileInput.current?.click()} size="sm" type="button">
            <Upload aria-hidden="true" />
            上传文件
          </Button>
          <input accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.md,.markdown,application/pdf,image/png,image/jpeg,image/webp,image/gif,text/markdown" className="visually-hidden" id="file-upload" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void startUpload(file); event.currentTarget.value = ""; }} ref={fileInput} type="file" />
          <Button onClick={() => void create("folder")} size="sm" type="button" variant="outline">
            <FolderPlus aria-hidden="true" />
            新建文件夹
          </Button>
          <Button onClick={() => void create("document")} size="sm" type="button" variant="outline">
            <FilePlus2 aria-hidden="true" />
            新建 Markdown
          </Button>
          <form className="hidden items-center gap-1.5 sm:flex" onSubmit={(event) => void runSearch(event)}>
            <label className="visually-hidden" htmlFor="file-search">搜索文件</label>
            <Input className="h-8 w-[196px] bg-surface text-xs placeholder:text-text-secondary" id="file-search" onChange={(event) => setSearchQuery(event.target.value)} placeholder="搜索名称或 Markdown 内容" type="search" value={searchQuery} />
            <Button disabled={isSearching} size="sm" type="submit" variant="outline">
              <Search aria-hidden="true" />
              {isSearching ? "搜索中…" : "搜索"}
            </Button>
            {submittedQuery ? (
              <Button onClick={clearSearch} size="sm" type="button" variant="ghost">
                <X aria-hidden="true" />
                清除
              </Button>
            ) : null}
          </form>
        </div>
        {upload.kind !== "idle" ? (
          <div
            aria-live="polite"
            className={cn(
              "flex min-h-12 flex-wrap items-center gap-3 border-b border-border-subtle px-[18px] py-2 text-text-secondary",
              upload.kind === "success" && "bg-success-background text-success",
              upload.kind === "error" && "bg-error-background text-error",
            )}
            role="status"
          >
            <span>{upload.message}</span>
            {upload.kind === "uploading" ? <Progress aria-label="上传进度" className="h-2 w-[150px] bg-surface-overlay" value={upload.progress} /> : null}
            {upload.kind === "error" && pendingFile ? (
              <Button onClick={() => void startUpload(pendingFile)} size="sm" type="button" variant="outline">
                <RotateCcw aria-hidden="true" />
                重新尝试
              </Button>
            ) : null}
          </div>
        ) : null}
        {error ? (
          <Alert className="mx-4 my-2 w-auto" variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {submittedQuery && searchResults ? (
          <>
            <div className="search-summary border-t border-border-subtle px-[18px] py-2.5 text-xs text-text-secondary">搜索 “{submittedQuery}” 的结果：{searchResults.folders.length + searchResults.documents.length} 项</div>
            <Table>
              <TableHeader>
                <TableRow className="border-border-subtle hover:bg-transparent">
                  <TableHead className="px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted">名称</TableHead>
                  <TableHead className="hidden px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted sm:table-cell">类型</TableHead>
                  <TableHead className="hidden px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted sm:table-cell">修改时间</TableHead>
                  <TableHead className="px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted">大小</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {searchResults.folders.map((folder) => (
                  <TableRow className={rowClass} key={folder.id}>
                    <TableCell className={cn(cellClass, "whitespace-normal text-text-primary")}><span className="inline-flex items-center gap-1.5"><Folder aria-hidden="true" className="size-4 text-file-folder" /><button onClick={() => void load(folder.id)} type="button">{folder.name}</button></span></TableCell>
                    <TableCell className={cn(cellClass, "hidden sm:table-cell")}>文件夹</TableCell>
                    <TableCell className={cn(cellClass, "hidden sm:table-cell")}>—</TableCell>
                    <TableCell className={cellClass}><Button className={actionButtonClass} onClick={() => void load(folder.id)} size="xs" type="button" variant="link">打开</Button></TableCell>
                  </TableRow>
                ))}
                {searchResults.documents.map((document) => (
                  <TableRow className={rowClass} key={document.id}>
                    <TableCell className={cn(cellClass, "whitespace-normal text-text-primary")}>
                      <span className="inline-flex items-center gap-1.5"><FileTypeIcon kind={document.kind} size={18} /><Link className="text-primary underline-offset-2 hover:underline" href={`/preview?documentId=${encodeURIComponent(document.id)}`}>{document.name}</Link></span>
                      {document.snippet ? <span className="search-snippet">{document.snippet}</span> : null}
                    </TableCell>
                    <TableCell className={cn(cellClass, "hidden sm:table-cell")}><Badge variant="outline">{documentTypeLabel(document)}</Badge></TableCell>
                    <TableCell className={cn(cellClass, "hidden sm:table-cell")}>{new Date(document.updatedAt).toLocaleString("zh-CN")}</TableCell>
                    <TableCell className={cellClass}>
                      {formatSize(document.sizeBytes)}{" "}
                      <Link className="text-primary underline-offset-2 hover:underline" href={`/preview?documentId=${encodeURIComponent(document.id)}`}>预览</Link>
                      {document.kind === "markdown" ? <> <Link className="text-primary underline-offset-2 hover:underline" href={`/editor?documentId=${encodeURIComponent(document.id)}`}>编辑</Link></> : null}
                    </TableCell>
                  </TableRow>
                ))}
                {!searchResults.folders.length && !searchResults.documents.length ? <EmptyRow description="尝试输入文件名称或 Markdown 正文中的关键词。" title="没有匹配结果" /> : null}
              </TableBody>
            </Table>
          </>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-border-subtle hover:bg-transparent">
                <TableHead className="px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted">名称</TableHead>
                <TableHead className="hidden px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted sm:table-cell">类型</TableHead>
                <TableHead className="hidden px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted sm:table-cell">修改时间</TableHead>
                <TableHead className="px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted">大小</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contents.folders.map((folder) => (
                <TableRow className={rowClass} key={folder.id}>
                  <TableCell className={cn(cellClass, "whitespace-normal text-text-primary")}><span className="inline-flex items-center gap-1.5"><Folder aria-hidden="true" className="size-4 text-file-folder" /><button className="underline-offset-2 hover:underline" onClick={() => void load(folder.id)} type="button">{folder.name}</button></span></TableCell>
                  <TableCell className={cn(cellClass, "hidden sm:table-cell")}><Badge variant="secondary">文件夹</Badge></TableCell>
                  <TableCell className={cn(cellClass, "hidden sm:table-cell")}>—</TableCell>
                  <TableCell className={cellClass}>
                    <Button className={actionButtonClass} onClick={() => void rename("folders", folder.id, folder.name)} size="xs" type="button" variant="link">重命名</Button>
                    {" "}
                    <Button className={actionButtonClass} onClick={() => void remove("folders", folder.id)} size="xs" type="button" variant="link">删除</Button>
                  </TableCell>
                </TableRow>
              ))}
              {contents.documents.map((document) => (
                <TableRow className={rowClass} key={document.id}>
                  <TableCell className={cn(cellClass, "whitespace-normal text-text-primary")}><span className="inline-flex items-center gap-1.5"><FileTypeIcon kind={document.kind} size={18} /><Link className="text-primary underline-offset-2 hover:underline" href={`/preview?documentId=${encodeURIComponent(document.id)}`}>{document.name}</Link></span></TableCell>
                  <TableCell className={cn(cellClass, "hidden sm:table-cell")}><Badge variant="outline">{documentTypeLabel(document)}</Badge></TableCell>
                  <TableCell className={cn(cellClass, "hidden sm:table-cell")}>{new Date(document.updatedAt).toLocaleString("zh-CN")}</TableCell>
                  <TableCell className={cellClass}>
                    {formatSize(document.sizeBytes)}{" "}
                    <Link className="text-primary underline-offset-2 hover:underline" href={`/preview?documentId=${encodeURIComponent(document.id)}`}>预览</Link>
                    {document.kind === "markdown" ? <> <Link className="text-primary underline-offset-2 hover:underline" href={`/editor?documentId=${encodeURIComponent(document.id)}`}>编辑</Link></> : null}{" "}
                    <Button className={actionButtonClass} onClick={() => void rename("documents", document.id, document.name)} size="xs" type="button" variant="link">重命名</Button>
                    {" "}
                    <Button className={actionButtonClass} onClick={() => void remove("documents", document.id)} size="xs" type="button" variant="link">删除</Button>
                  </TableCell>
                </TableRow>
              ))}
              {!contents.folders.length && !contents.documents.length ? <EmptyRow description="上传文件、创建文件夹或 Markdown 文档开始整理。" title="此文件夹为空" /> : null}
            </TableBody>
          </Table>
        )}
      </div>
    </Card>
  );
}
