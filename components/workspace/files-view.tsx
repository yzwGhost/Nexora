"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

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

  const renderTree = (items: Folder[]) => items.map((folder) => <li key={folder.id}><button className={folder.id === folderId ? "side-row active" : "side-row"} onClick={() => void load(folder.id)} type="button">{folder.name}</button>{folder.children?.length ? <ul>{renderTree(folder.children)}</ul> : null}</li>);

  return (
    <section aria-label="文件" className="panel browser">
      <aside aria-label="文件夹导航" className="browser-sidebar">
        <div className="side-section"><p>空间</p><button className={!folderId ? "side-row active" : "side-row"} onClick={() => void load(null)} type="button">全部文件</button></div>
        <div className="side-section"><p>文件夹</p><ul className="folder-tree">{renderTree(tree)}</ul></div>
      </aside>
      <div className="browser-main">
        <div className="page-toolbar">
          <p aria-label="面包屑" className="crumb">文件{contents.breadcrumbs.map((crumb) => <span key={crumb.id}> / <button onClick={() => void load(crumb.id)} type="button">{crumb.name}</button></span>)}</p>
          <button className="button primary" onClick={() => fileInput.current?.click()} type="button">上传文件</button>
          <input accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.md,.markdown,application/pdf,image/png,image/jpeg,image/webp,image/gif,text/markdown" className="visually-hidden" id="file-upload" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void startUpload(file); event.currentTarget.value = ""; }} ref={fileInput} type="file" />
          <button className="button" onClick={() => void create("folder")} type="button">新建文件夹</button>
          <button className="button" onClick={() => void create("document")} type="button">新建 Markdown</button>
          <form className="file-search" onSubmit={(event) => void runSearch(event)}>
            <label className="visually-hidden" htmlFor="file-search">搜索文件</label>
            <input id="file-search" onChange={(event) => setSearchQuery(event.target.value)} placeholder="搜索名称或 Markdown 内容" type="search" value={searchQuery} />
            <button className="button" disabled={isSearching} type="submit">{isSearching ? "搜索中…" : "搜索"}</button>
            {submittedQuery ? <button className="button" onClick={clearSearch} type="button">清除</button> : null}
          </form>
        </div>
        {upload.kind !== "idle" ? <div aria-live="polite" className={`upload-status ${upload.kind}`} role="status"><span>{upload.message}</span>{upload.kind === "uploading" ? <progress aria-label="上传进度" max="100" value={upload.progress}>{upload.progress}%</progress> : null}{upload.kind === "error" && pendingFile ? <button className="button" onClick={() => void startUpload(pendingFile)} type="button">重新尝试</button> : null}</div> : null}
        <div className="file-table" role="table">
          <div className="file-table-head" role="row"><span role="columnheader">名称</span><span role="columnheader">类型</span><span role="columnheader">修改时间</span><span role="columnheader">大小</span></div>
          {error ? <p className="login-error" role="alert">{error}</p> : null}
          {submittedQuery && searchResults ? (
            <>
              <div className="search-summary">搜索 “{submittedQuery}” 的结果：{searchResults.folders.length + searchResults.documents.length} 项</div>
              {searchResults.folders.map((folder) => <div className="file-row" key={folder.id} role="row"><span role="cell">📁 <button onClick={() => void load(folder.id)} type="button">{folder.name}</button></span><span role="cell">文件夹</span><span role="cell">—</span><span role="cell"><button onClick={() => void load(folder.id)} type="button">打开</button></span></div>)}
              {searchResults.documents.map((document) => <div className="file-row" key={document.id} role="row"><span className="search-result-cell" role="cell">📝 <Link href={`/preview?documentId=${encodeURIComponent(document.id)}`}>{document.name}</Link>{document.snippet ? <span className="search-snippet">{document.snippet}</span> : null}</span><span role="cell">{documentTypeLabel(document)}</span><span role="cell">{new Date(document.updatedAt).toLocaleString("zh-CN")}</span><span role="cell">{formatSize(document.sizeBytes)} <Link href={`/preview?documentId=${encodeURIComponent(document.id)}`}>预览</Link>{document.kind === "markdown" ? <> <Link href={`/editor?documentId=${encodeURIComponent(document.id)}`}>编辑</Link></> : null}</span></div>)}
              {!searchResults.folders.length && !searchResults.documents.length ? <div className="file-empty" role="row"><div role="cell"><strong>没有匹配结果</strong><p>尝试输入文件名称或 Markdown 正文中的关键词。</p></div></div> : null}
            </>
          ) : (
            <>
              {contents.folders.map((folder) => <div className="file-row" key={folder.id} role="row"><span role="cell">📁 <button onClick={() => void load(folder.id)} type="button">{folder.name}</button></span><span role="cell">文件夹</span><span role="cell">—</span><span role="cell"><button onClick={() => void rename("folders", folder.id, folder.name)} type="button">重命名</button> <button onClick={() => void remove("folders", folder.id)} type="button">删除</button></span></div>)}
              {contents.documents.map((document) => <div className="file-row" key={document.id} role="row"><span role="cell">📝 <Link href={`/preview?documentId=${encodeURIComponent(document.id)}`}>{document.name}</Link></span><span role="cell">{documentTypeLabel(document)}</span><span role="cell">{new Date(document.updatedAt).toLocaleString("zh-CN")}</span><span role="cell">{formatSize(document.sizeBytes)} <Link href={`/preview?documentId=${encodeURIComponent(document.id)}`}>预览</Link>{document.kind === "markdown" ? <> <Link href={`/editor?documentId=${encodeURIComponent(document.id)}`}>编辑</Link></> : null} <button onClick={() => void rename("documents", document.id, document.name)} type="button">重命名</button> <button onClick={() => void remove("documents", document.id)} type="button">删除</button></span></div>)}
              {!contents.folders.length && !contents.documents.length ? <div className="file-empty" role="row"><div role="cell"><strong>此文件夹为空</strong><p>上传文件、创建文件夹或 Markdown 文档开始整理。</p></div></div> : null}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
