"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronDown, ChevronRight, FilePlus2, FolderPlus, LayoutGrid, List, RotateCcw, Search, Upload, X } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileTypeIcon } from "@/components/workspace/file-type-icon";
import { PreviewDialog } from "@/components/workspace/preview-dialog";
import { cn } from "@/lib/utils";

type Folder = { id: string; name: string; parentId: string | null; children?: Folder[]; documents?: Document[] };
type Document = { id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; updatedAt: string };
type Contents = { breadcrumbs: Array<{ id: string; name: string }>; folders: Folder[]; documents: Document[] };
type UploadState = { kind: "error" | "idle" | "success" | "uploading"; message: string; progress: number };
type UploadIntent = { credential: { key: string; token: string; uploadUrl: string }; intentId: string };
type SearchFolder = { id: string; name: string; parentId: string | null };
type SearchDocument = Document & { folderId: string | null; match: "content" | "name"; snippet?: string };
type SearchResults = { documents: SearchDocument[]; folders: SearchFolder[]; query: string };
type DisplayFolder = { id: string; name: string; parentId?: string | null; children?: Folder[]; documents?: Document[] };
type DisplayDocument = Document & { snippet?: string };
type ViewMode = "grid" | "list";
type FormDialogKind = "create-document" | "create-folder" | "rename-document" | "rename-folder";
type FormDialogState = { kind: FormDialogKind; id?: string; currentName?: string; title: string; description: string; label: string; placeholder: string; confirmLabel: string };
type DeleteTarget = { kind: "folders" | "documents"; id: string; name: string };

const supportedMimeTypes = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif", "text/markdown"]);
const fallbackMimeTypes: Record<string, string> = { gif: "image/gif", jpeg: "image/jpeg", jpg: "image/jpeg", markdown: "text/markdown", md: "text/markdown", pdf: "application/pdf", png: "image/png", webp: "image/webp" };
const linkActionClass = "rounded px-1 py-0.5 text-[11.5px] text-text-link transition-colors hover:bg-primary-subtle hover:text-primary-hover";
const rowClass = "file-row border-border-subtle hover:bg-surface-hover";
const cellClass = "px-[18px] py-2.5 text-text-secondary";
const cardClass = "group/card relative flex min-h-[196px] min-w-0 flex-col items-center justify-center rounded-[10px] bg-transparent px-3.5 pt-[26px] pb-[18px] text-center transition-colors hover:bg-surface-hover";
const MIN_DELETE_LOADING_MS = 600;
const DEFAULT_TREE_WIDTH = 252;
const MIN_TREE_WIDTH = 180;
const MAX_TREE_WIDTH = 440;
const TREE_WIDTH_STORAGE_KEY = "nexora.files.treeWidth";

function waitForMinimumLoading(startedAt: number) {
  const remaining = MIN_DELETE_LOADING_MS - (Date.now() - startedAt);
  return remaining > 0 ? new Promise<void>((resolve) => window.setTimeout(resolve, remaining)) : Promise.resolve();
}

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

function countTreeItems(folders: Folder[]): number {
  return folders.reduce((total, folder) => total + 1 + (folder.documents?.length ?? 0) + countTreeItems(folder.children ?? []), 0);
}

function findFolderPath(folders: Folder[], id: string): string[] | null {
  for (const folder of folders) {
    if (folder.id === id) return [folder.id];
    const childPath = folder.children ? findFolderPath(folder.children, id) : null;
    if (childPath) return [folder.id, ...childPath];
  }
  return null;
}

function findFolderName(folders: Folder[], id: string): string | null {
  for (const folder of folders) {
    if (folder.id === id) return folder.name;
    const childName = folder.children ? findFolderName(folder.children, id) : null;
    if (childName) return childName;
  }
  return null;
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

function EmptyRow({ description, title }: Readonly<{ description: string; title: string }>) {
  return (
    <TableRow className="border-border-subtle hover:bg-transparent">
      <TableCell className="h-[280px] whitespace-normal px-[18px] text-center" colSpan={5}>
        <strong className="block text-text-primary">{title}</strong>
        <p className="mx-auto mt-1.5 max-w-[340px] text-sm leading-relaxed text-text-secondary">{description}</p>
      </TableCell>
    </TableRow>
  );
}

export function FilesView() {
  const fileInput = useRef<HTMLInputElement>(null);
  const loadRequestId = useRef(0);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [tree, setTree] = useState<Folder[]>([]);
  const [rootDocuments, setRootDocuments] = useState<Document[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [contents, setContents] = useState<Contents>({ breadcrumbs: [], documents: [], folders: [] });
  const [folderId, setFolderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [upload, setUpload] = useState<UploadState>({ kind: "idle", message: "", progress: 0 });
  const [searchQuery, setSearchQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [formDialog, setFormDialog] = useState<FormDialogState | null>(null);
  const [formValue, setFormValue] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [previewDocumentId, setPreviewDocumentId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"preview" | "edit">("preview");
  const [treeWidth, setTreeWidth] = useState(DEFAULT_TREE_WIDTH);
  const [isResizingTree, setIsResizingTree] = useState(false);
  const treeResizeDrag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);

  const load = useCallback(async (nextFolderId: string | null, refreshTree = false) => {
    const requestId = ++loadRequestId.current;
    setIsLoading(true);
    try {
      const query = nextFolderId ? `?folderId=${encodeURIComponent(nextFolderId)}` : "?contents=1";
      const [contentsResponse, treeResponse] = await Promise.all([fetch(`/api/metadata/folders${query}`), refreshTree ? fetch("/api/metadata/tree") : Promise.resolve(null)]);
      if (requestId !== loadRequestId.current) return;
      if (!contentsResponse.ok || (treeResponse && !treeResponse.ok)) { setError("无法加载文件元数据。"); return; }
      const contentsPayload = await contentsResponse.json() as Contents;
      if (requestId !== loadRequestId.current) return;
      if (treeResponse) {
        const treePayload = await treeResponse.json() as { folders: Folder[]; rootDocuments?: Document[] };
        if (requestId !== loadRequestId.current) return;
        setTree(treePayload.folders);
        setRootDocuments(treePayload.rootDocuments ?? []);
        if (nextFolderId) {
          const path = findFolderPath(treePayload.folders, nextFolderId);
          if (path) setExpandedIds((current) => { const next = new Set(current); for (const id of path) next.add(id); return next; });
        }
      }
      setContents(contentsPayload); setFolderId(nextFolderId); setError(null);
      setSearchQuery(""); setSubmittedQuery(""); setSearchResults(null);
    } catch {
      if (requestId === loadRequestId.current) setError("无法加载文件元数据。");
    } finally {
      if (requestId === loadRequestId.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      const requestedDocumentId = params.get("documentId");
      if (requestedDocumentId) {
        setPreviewDocumentId(requestedDocumentId);
        setPreviewMode(params.get("mode") === "edit" ? "edit" : "preview");
      }
      void load(null, true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [load]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const saved = Number(window.localStorage.getItem(TREE_WIDTH_STORAGE_KEY));
        if (Number.isFinite(saved) && saved >= MIN_TREE_WIDTH && saved <= MAX_TREE_WIDTH) setTreeWidth(saved);
      } catch {
        // localStorage may be unavailable; keep the default width.
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(TREE_WIDTH_STORAGE_KEY, String(treeWidth));
    } catch {
      // localStorage may be unavailable; the current session still works.
    }
  }, [treeWidth]);

  useEffect(() => {
    if (upload.kind !== "success" && upload.kind !== "error") return undefined;
    const timeout = window.setTimeout(() => {
      setUpload((current) =>
        current.kind === upload.kind && current.message === upload.message
          ? { kind: "idle", message: "", progress: 0 }
          : current,
      );
    }, upload.kind === "success" ? 4000 : 6000);
    return () => window.clearTimeout(timeout);
  }, [upload.kind, upload.message]);

  function handleTreeResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    treeResizeDrag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: treeWidth };
    setIsResizingTree(true);
  }

  function handleTreeResizeMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = treeResizeDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const nextWidth = Math.min(MAX_TREE_WIDTH, Math.max(MIN_TREE_WIDTH, Math.round(drag.startWidth + event.clientX - drag.startX)));
    setTreeWidth(nextWidth);
  }

  function endTreeResize(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = treeResizeDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    treeResizeDrag.current = null;
    setIsResizingTree(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleTreeResizeKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" ? -16 : 16;
    setTreeWidth((current) => Math.min(MAX_TREE_WIDTH, Math.max(MIN_TREE_WIDTH, current + delta)));
  }

  function openPreview(id: string, mode: "preview" | "edit" = "preview") {
    setPreviewDocumentId(id);
    setPreviewMode(mode);
  }

  function closePreview() {
    setPreviewDocumentId(null);
    if (typeof window !== "undefined" && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.has("documentId")) window.history.replaceState(null, "", window.location.pathname);
    }
  }

  function selectFolder(nextFolderId: string | null) {
    if (nextFolderId) {
      const path = findFolderPath(tree, nextFolderId);
      if (path) setExpandedIds((current) => { const next = new Set(current); for (const id of path) next.add(id); return next; });
    }
    void load(nextFolderId);
  }

  function toggleExpanded(id: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function openCreateDialog(kind: "folder" | "document") {
    setFormValue("");
    setFormError(null);
    setFormDialog({
      kind: kind === "folder" ? "create-folder" : "create-document",
      title: kind === "folder" ? "新建文件夹" : "新建 Markdown 文档",
      description: kind === "folder" ? "在当前文件夹下创建一个新文件夹。" : "创建 Markdown 文档后将自动进入编辑器。",
      label: kind === "folder" ? "文件夹名称" : "文档名称",
      placeholder: kind === "folder" ? "例如：项目文档" : "例如：会议记录.md",
      confirmLabel: "创建",
    });
  }

  function openRenameDialog(kind: "folders" | "documents", id: string, currentName: string) {
    setFormValue(currentName);
    setFormError(null);
    setFormDialog({
      kind: kind === "folders" ? "rename-folder" : "rename-document",
      id,
      currentName,
      title: kind === "folders" ? "重命名文件夹" : "重命名文档",
      description: "输入新的名称。",
      label: "新名称",
      placeholder: currentName,
      confirmLabel: "保存",
    });
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formDialog || pendingAction) return;
    const name = formValue.trim();
    if (!name) { setFormError("名称不能为空。"); return; }
    const dialog = formDialog;
    setFormError(null);
    if ((dialog.kind === "rename-folder" || dialog.kind === "rename-document") && name === dialog.currentName) { setFormDialog(null); return; }
    setFormDialog(null);
    if (dialog.kind === "create-folder") { await create("folder", name); return; }
    if (dialog.kind === "create-document") { await create("document", name); return; }
    if (dialog.kind === "rename-folder" && dialog.id) { await rename("folders", dialog.id, name); return; }
    if (dialog.kind === "rename-document" && dialog.id) { await rename("documents", dialog.id, name); }
  }

  async function confirmRemove() {
    if (!deleteTarget || pendingAction) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    await remove(target.kind, target.id);
  }

  async function create(kind: "folder" | "document", name: string) {
    if (!name) return;
    setPendingAction(kind === "folder" ? "正在创建文件夹…" : "正在创建 Markdown…");
    try {
      const response = await fetch(kind === "folder" ? "/api/metadata/folders" : "/api/metadata/documents", { body: JSON.stringify(kind === "folder" ? { name, parentId: folderId } : { kind: "markdown", mimeType: "text/markdown", name, parentId: folderId }), headers: { "Content-Type": "application/json" }, method: "POST" });
      const payload = await response.json().catch(() => ({ error: "创建失败" })) as { document?: { id: string }; error?: string };
      if (!response.ok) { setError(payload.error ?? "创建失败"); return; }
      if (kind === "document" && payload.document) { openPreview(payload.document.id, "edit"); await load(folderId, true); return; }
      await load(folderId, true);
    } finally {
      setPendingAction(null);
    }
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
      await load(folderId, true);
    } catch (uploadError) {
      setUpload({ kind: "error", message: uploadError instanceof Error ? uploadError.message : "文件上传失败，请重新尝试。", progress: 0 });
    }
  }

  async function rename(kind: "folders" | "documents", id: string, name: string) {
    if (!name) return;
    setPendingAction("正在重命名…");
    try {
      const response = await fetch(`/api/metadata/${kind}/${id}`, { body: JSON.stringify({ name }), headers: { "Content-Type": "application/json" }, method: "PATCH" });
      if (!response.ok) { setError((await response.json().catch(() => ({ error: "重命名失败" }))).error); return; } await load(folderId, true);
    } finally {
      setPendingAction(null);
    }
  }

  async function remove(kind: "folders" | "documents", id: string) {
    const startedAt = Date.now();
    setPendingAction("正在移入回收站…");
    try {
      const response = await fetch(`/api/metadata/${kind}/${id}`, { method: "DELETE" });
      if (!response.ok) { setError((await response.json().catch(() => ({ error: "删除失败" }))).error); return; } await load(folderId, true);
    } finally {
      await waitForMinimumLoading(startedAt);
      setPendingAction(null);
    }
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

  const isSearchMode = Boolean(submittedQuery && searchResults);
  const displayFolders: DisplayFolder[] = isSearchMode && searchResults ? searchResults.folders : contents.folders;
  const displayDocuments: DisplayDocument[] = isSearchMode && searchResults ? searchResults.documents : contents.documents;
  const selectedFolderName = folderId ? (findFolderName(tree, folderId) ?? "文件夹") : "全部文件";
  const rootItemCount = rootDocuments.length + countTreeItems(tree);
  const isBusy = isLoading || pendingAction !== null || isSearching;
  const isMutating = pendingAction !== null;
  const busyLabel = pendingAction ?? (isSearching ? "正在搜索…" : "正在加载…");

  const renderItemActions = (kind: "folders" | "documents", id: string, name: string) => (
    <div className="flex items-center justify-end gap-2">
      <button className={linkActionClass} onClick={() => openRenameDialog(kind, id, name)} type="button">重命名</button>
      <button className={cn(linkActionClass, "text-error hover:bg-error-background hover:text-error")} onClick={() => setDeleteTarget({ kind, id, name })} type="button">删除</button>
    </div>
  );

  const renderCardActions = (kind: "folders" | "documents", id: string, name: string) => (
    <div className="absolute top-2 right-2 z-10 flex items-center gap-1 rounded-md border border-border-default bg-surface-overlay px-1.5 py-1 text-[11px] opacity-0 transition-opacity group-hover/card:opacity-100 focus-within:opacity-100 max-md:opacity-100">
      <button className="rounded px-1 py-0.5 text-text-secondary hover:text-text-primary" onClick={() => openRenameDialog(kind, id, name)} type="button">重命名</button>
      <button className="rounded px-1 py-0.5 text-error hover:bg-error-background" onClick={() => setDeleteTarget({ kind, id, name })} type="button">删除</button>
    </div>
  );

  const renderTreeFile = (document: Document) => (
    <li key={document.id}>
      <button className="flex min-h-[30px] w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary" onClick={() => openPreview(document.id)} type="button">
        <FileTypeIcon kind={document.kind} size={17} />
        <span className="min-w-0 truncate">{document.name}</span>
      </button>
    </li>
  );

  const renderTree = (items: Folder[]) => items.map((folder) => {
    const expanded = expandedIds.has(folder.id) || folder.id === folderId;
    const documents = folder.documents ?? [];
    const children = folder.children ?? [];
    const itemCount = documents.length + countTreeItems(children);
    return (
      <li key={folder.id}>
        <div className="flex items-center gap-0.5">
          <button
            aria-label={expanded ? `收起 ${folder.name}` : `展开 ${folder.name}`}
            className="grid size-5 shrink-0 place-items-center rounded text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
            onClick={() => toggleExpanded(folder.id)}
            type="button"
          >
            {expanded ? <ChevronDown aria-hidden="true" className="size-3.5" /> : <ChevronRight aria-hidden="true" className="size-3.5" />}
          </button>
          <button
            className={cn("flex min-h-8 min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors", folder.id === folderId ? "bg-primary-subtle text-primary" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary")}
            onClick={() => selectFolder(folder.id)}
            type="button"
          >
            <FileTypeIcon kind="file" size={17} />
            <span className="min-w-0 flex-1 truncate">{folder.name}</span>
            <span className={cn("min-w-5 rounded px-1.5 py-px text-center font-mono text-[10px]", folder.id === folderId ? "bg-primary/15 text-primary" : "bg-surface-hover text-text-muted")}>{itemCount}</span>
          </button>
        </div>
        {expanded ? (
          <div className="ml-[13px] border-l border-border-subtle pl-2.5">
            {children.length ? <ul className="space-y-0.5">{renderTree(children)}</ul> : null}
            {documents.length ? <ul className="space-y-0.5">{documents.map(renderTreeFile)}</ul> : null}
          </div>
        ) : null}
      </li>
    );
  });

  return (
    <section
      aria-label="文件库"
      className={cn("grid min-h-[calc(100vh-72px)] grid-cols-1 gap-0 overflow-hidden border-x-0 border-t-0 border-b-0 bg-surface py-0 md:grid-cols-[var(--file-tree-width)_minmax(0,1fr)]", isResizingTree && "cursor-col-resize select-none")}
      style={{ "--file-tree-width": `${treeWidth}px` } as CSSProperties}
    >
      <aside aria-label="文件夹导航" className="relative hidden min-w-0 flex-col border-r border-border-default md:flex">
        <div className="flex h-[54px] items-center justify-between border-b border-border-subtle pl-4 pr-3">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-text-primary">
            <FileTypeIcon kind="file" size={16} />
            文件
          </span>
          <div className="flex items-center gap-0.5">
            <Button aria-label="新建文件夹" className="size-7 p-0 text-text-secondary" disabled={isMutating} onClick={() => openCreateDialog("folder")} size="icon" type="button" variant="ghost">
              <FolderPlus aria-hidden="true" />
            </Button>
            <Button aria-label="新建 Markdown" className="size-7 p-0 text-text-secondary" disabled={isMutating} onClick={() => openCreateDialog("document")} size="icon" type="button" variant="ghost">
              <FilePlus2 aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-3.5 pt-2.5">
          <button
            className={cn("flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors", folderId === null ? "bg-primary-subtle text-primary" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary")}
            onClick={() => selectFolder(null)}
            type="button"
          >
            <FileTypeIcon kind="file" size={17} />
            <span className="min-w-0 flex-1 truncate">全部文件</span>
            <span className={cn("min-w-5 rounded px-1.5 py-px text-center font-mono text-[10px]", folderId === null ? "bg-primary/15 text-primary" : "bg-surface-hover text-text-muted")}>{rootItemCount}</span>
          </button>
          {folderId === null && rootDocuments.length > 0 ? (
            <div className="ml-[13px] border-l border-border-subtle pl-2.5">
              <ul className="mt-0.5 space-y-0.5">{rootDocuments.map(renderTreeFile)}</ul>
            </div>
          ) : null}
          <ul className="mt-0.5 space-y-0.5">{renderTree(tree)}</ul>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border-subtle px-3.5 py-2.5 text-[11px] text-text-muted">
          <span className="min-w-0 truncate">当前文件夹：{selectedFolderName}</span>
          <span className="shrink-0">{contents.folders.length + contents.documents.length} 项</span>
        </div>
        <div
          aria-label="调整文件树宽度"
          aria-orientation="vertical"
          aria-valuemax={MAX_TREE_WIDTH}
          aria-valuemin={MIN_TREE_WIDTH}
          aria-valuenow={treeWidth}
          className="group absolute inset-y-0 -right-1 z-20 hidden w-2 cursor-col-resize touch-none select-none md:block"
          onDoubleClick={() => setTreeWidth(DEFAULT_TREE_WIDTH)}
          onKeyDown={handleTreeResizeKey}
          onPointerCancel={endTreeResize}
          onPointerDown={handleTreeResizeStart}
          onPointerMove={handleTreeResizeMove}
          onPointerUp={endTreeResize}
          role="separator"
          tabIndex={0}
          title="拖动调整文件树宽度"
        >
          <span className="pointer-events-none absolute inset-y-0 right-1 w-px bg-transparent transition-colors group-hover:bg-primary/60 group-focus-visible:bg-primary/60" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <div className="border-b border-border-subtle">
          <div className="flex min-h-[54px] items-center gap-3.5 border-b border-border-subtle px-[18px]">
            <p aria-label="面包屑" className="flex min-w-0 flex-1 items-center gap-2 truncate text-[13px] text-text-secondary">
              <button className="text-inherit hover:text-text-primary" onClick={() => selectFolder(null)} type="button">文件</button>
              {contents.breadcrumbs.map((crumb) => (
                <span className="inline-flex min-w-0 items-center gap-2" key={crumb.id}>
                  <span className="text-text-disabled">/</span>
                  <button className="truncate text-text-primary hover:text-primary" onClick={() => selectFolder(crumb.id)} type="button">{crumb.name}</button>
                </span>
              ))}
            </p>
            <form className="hidden items-center gap-1.5 lg:flex" onSubmit={(event) => void runSearch(event)}>
              <label className="sr-only" htmlFor="file-search">搜索文件</label>
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-text-muted" />
                <Input className="h-[34px] w-[230px] bg-background pl-8 text-xs placeholder:text-text-muted" id="file-search" onChange={(event) => setSearchQuery(event.target.value)} placeholder="搜索名称或 Markdown 内容" type="search" value={searchQuery} />
              </div>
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
            <div className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-border-default bg-background p-0.5" aria-label="切换文件视图" role="tablist">
              <button
                aria-selected={viewMode === "list"}
                className={cn("inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs transition-colors", viewMode === "list" ? "bg-surface-active text-text-primary" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary")}
                onClick={() => setViewMode("list")}
                role="tab"
                type="button"
              >
                <List aria-hidden="true" className={cn("size-3.5", viewMode === "list" && "text-primary")} />
                列表
              </button>
              <button
                aria-selected={viewMode === "grid"}
                className={cn("inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs transition-colors", viewMode === "grid" ? "bg-surface-active text-text-primary" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary")}
                onClick={() => setViewMode("grid")}
                role="tab"
                type="button"
              >
                <LayoutGrid aria-hidden="true" className={cn("size-3.5", viewMode === "grid" && "text-primary")} />
                图标
              </button>
            </div>
          </div>
          <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-2 px-[18px] py-2">
            <div className="text-xs text-text-secondary">
              <strong className="font-semibold text-text-primary">{displayFolders.length + displayDocuments.length}</strong> 个项目
              <span className="mx-1.5 text-text-disabled">·</span>
              {displayFolders.length} 个文件夹
              <span className="mx-1.5 text-text-disabled">·</span>
              {displayDocuments.length} 个文件
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={isMutating} onClick={() => openCreateDialog("folder")} size="sm" type="button" variant="outline">
                <FolderPlus aria-hidden="true" />
                新建文件夹
              </Button>
              <Button disabled={isMutating} onClick={() => openCreateDialog("document")} size="sm" type="button" variant="outline">
                <FilePlus2 aria-hidden="true" />
                新建 Markdown
              </Button>
              <Button disabled={isMutating} onClick={() => fileInput.current?.click()} size="sm" type="button">
                <Upload aria-hidden="true" />
                上传文件
              </Button>
              <input accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.md,.markdown,application/pdf,image/png,image/jpeg,image/webp,image/gif,text/markdown" className="visually-hidden" id="file-upload" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void startUpload(file); event.currentTarget.value = ""; }} ref={fileInput} type="file" />
            </div>
          </div>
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

        {isSearchMode && searchResults ? (
          <div className="search-summary border-b border-border-subtle px-[18px] py-2.5 text-xs text-text-secondary">搜索 “{submittedQuery}” 的结果：{searchResults.folders.length + searchResults.documents.length} 项</div>
        ) : null}

        <div aria-busy={isBusy} className="relative flex-1">
        {viewMode === "list" ? (
          <Table>
            <TableHeader>
              <TableRow className="border-border-subtle hover:bg-transparent">
                <TableHead className="px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted">名称</TableHead>
                <TableHead className="hidden px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted sm:table-cell">类型</TableHead>
                <TableHead className="hidden px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted lg:table-cell">修改时间</TableHead>
                <TableHead className="hidden px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted lg:table-cell">大小</TableHead>
                <TableHead className="px-[18px] py-2 text-right font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayFolders.map((folder) => (
                <TableRow className={rowClass} key={folder.id}>
                  <TableCell className={cn(cellClass, "whitespace-normal text-text-primary")}>
                    <span className="inline-flex items-center gap-1.5">
                      <FileTypeIcon kind="file" size={18} />
                      <button className="text-left underline-offset-2 hover:underline" onClick={() => selectFolder(folder.id)} type="button">{folder.name}</button>
                    </span>
                  </TableCell>
                  <TableCell className={cn(cellClass, "hidden sm:table-cell")}><Badge variant="secondary">文件夹</Badge></TableCell>
                  <TableCell className={cn(cellClass, "hidden lg:table-cell")}>—</TableCell>
                  <TableCell className={cn(cellClass, "hidden lg:table-cell")}>—</TableCell>
                  <TableCell className={cellClass}>
                    {renderItemActions("folders", folder.id, folder.name)}
                  </TableCell>
                </TableRow>
              ))}
              {displayDocuments.map((document) => (
                <TableRow className={rowClass} key={document.id}>
                  <TableCell className={cn(cellClass, "whitespace-normal text-text-primary")}>
                    <span className="inline-flex items-center gap-1.5">
                      <FileTypeIcon kind={document.kind} size={18} />
                      <button className="text-left text-primary underline-offset-2 hover:underline" onClick={() => openPreview(document.id)} type="button">{document.name}</button>
                    </span>
                    {document.snippet ? <span className="search-snippet">{document.snippet}</span> : null}
                  </TableCell>
                  <TableCell className={cn(cellClass, "hidden sm:table-cell")}><Badge variant="outline">{documentTypeLabel(document)}</Badge></TableCell>
                  <TableCell className={cn(cellClass, "hidden lg:table-cell")}>{new Date(document.updatedAt).toLocaleString("zh-CN")}</TableCell>
                  <TableCell className={cn(cellClass, "hidden lg:table-cell")}>{formatSize(document.sizeBytes)}</TableCell>
                  <TableCell className={cellClass}>
                    {renderItemActions("documents", document.id, document.name)}
                  </TableCell>
                </TableRow>
              ))}
              {!displayFolders.length && !displayDocuments.length ? <EmptyRow description="上传文件、创建文件夹或 Markdown 文档开始整理。" title={isSearchMode ? "没有匹配结果" : "此文件夹为空"} /> : null}
            </TableBody>
          </Table>
        ) : (
          <div className="p-4 pb-6">
            {displayFolders.length || displayDocuments.length ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3.5">
                {displayFolders.map((folder) => (
                  <article className={cardClass} key={folder.id}>
                    {renderCardActions("folders", folder.id, folder.name)}
                    <button className="flex w-full flex-col items-center" onClick={() => selectFolder(folder.id)} type="button">
                      <span className="grid size-[78px] place-items-center">
                        <FileTypeIcon kind="file" size={78} />
                      </span>
                      <span className="mt-3.5 line-clamp-2 min-h-[38px] max-w-full text-[13px] font-semibold text-text-primary">{folder.name}</span>
                    </button>
                  </article>
                ))}
                {displayDocuments.map((document) => (
                  <article className={cardClass} key={document.id}>
                    {renderCardActions("documents", document.id, document.name)}
                    <button className="flex w-full flex-col items-center" onClick={() => openPreview(document.id)} type="button">
                      <span className="grid size-[78px] place-items-center">
                        <FileTypeIcon kind={document.kind} size={78} />
                      </span>
                      <span className="mt-3.5 line-clamp-2 min-h-[38px] max-w-full text-[13px] font-semibold text-text-primary">{document.name}</span>
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="grid min-h-[280px] place-items-center text-center text-text-secondary">
                <div>
                  <strong className="block text-text-primary">{isSearchMode ? "没有匹配结果" : "此文件夹为空"}</strong>
                  <p className="mx-auto mt-1.5 max-w-[340px] text-sm leading-relaxed text-text-secondary">上传文件、创建文件夹或 Markdown 文档开始整理。</p>
                </div>
              </div>
            )}
          </div>
        )}
          {isBusy ? (
            <div className="absolute inset-0 z-20 grid place-items-center bg-background/60 backdrop-blur-[1px]" role="status" aria-live="polite">
              <div className="flex flex-col items-center gap-2.5 rounded-xl border border-border-default bg-surface-elevated/95 px-6 py-4 text-sm text-text-secondary shadow-lg">
                <Image alt="" height={64} loading="eager" src="/brand/nexora-loader.svg" unoptimized width={64} />
                <span>{busyLabel}</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <Dialog open={formDialog !== null} onOpenChange={(open) => { if (!open) { setFormDialog(null); setFormError(null); } }}>
        <DialogContent className="border-border-default bg-surface-elevated sm:max-w-[420px]">
          <form onSubmit={(event) => void submitForm(event)}>
            <DialogHeader>
              <DialogTitle>{formDialog?.title ?? ""}</DialogTitle>
              <DialogDescription>{formDialog?.description ?? ""}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2 py-4">
              <Label htmlFor="file-dialog-name">{formDialog?.label ?? "名称"}</Label>
              <Input id="file-dialog-name" autoFocus onChange={(event) => { setFormValue(event.target.value); if (formError) setFormError(null); }} placeholder={formDialog?.placeholder} value={formValue} />
              {formError ? <p className="m-0 text-xs text-error" role="alert">{formError}</p> : null}
            </div>
            <DialogFooter>
              <Button onClick={() => { setFormDialog(null); setFormError(null); }} type="button" variant="outline">取消</Button>
              <Button disabled={pendingAction !== null} type="submit">{formDialog?.confirmLabel ?? "确认"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent className="border-border-default bg-surface-elevated">
          <AlertDialogHeader>
            <AlertDialogTitle>移入回收站？</AlertDialogTitle>
            <AlertDialogDescription>{deleteTarget ? `确认将“${deleteTarget.name}”移入回收站？可在回收站中恢复。` : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmRemove()} variant="destructive">移入回收站</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PreviewDialog documentId={previewDocumentId} initialMode={previewMode} key={`${previewDocumentId ?? "closed"}-${previewMode}`} onClose={closePreview} />
    </section>
  );
}
