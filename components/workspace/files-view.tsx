"use client";

import { useCallback, useEffect, useState } from "react";

type Folder = { id: string; name: string; parentId: string | null; children?: Folder[] };
type Document = { id: string; name: string; kind: string; sizeBytes: number; updatedAt: string };
type Contents = { breadcrumbs: Array<{ id: string; name: string }>; folders: Folder[]; documents: Document[] };

export function FilesView() {
  const [tree, setTree] = useState<Folder[]>([]);
  const [contents, setContents] = useState<Contents>({ breadcrumbs: [], documents: [], folders: [] });
  const [folderId, setFolderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (nextFolderId: string | null) => {
    const query = nextFolderId ? `?folderId=${encodeURIComponent(nextFolderId)}` : "?contents=1";
    const [treeResponse, contentsResponse] = await Promise.all([fetch("/api/metadata/tree"), fetch(`/api/metadata/folders${query}`)]);
    if (!treeResponse.ok || !contentsResponse.ok) { setError("无法加载文件元数据。"); return; }
    const treePayload = await treeResponse.json() as { folders: Folder[] };
    const contentsPayload = await contentsResponse.json() as Contents;
    setTree(treePayload.folders); setContents(contentsPayload); setFolderId(nextFolderId); setError(null);
  }, []);

  useEffect(() => {
    void Promise.all([fetch("/api/metadata/tree"), fetch("/api/metadata/folders?contents=1")]).then(async ([treeResponse, contentsResponse]) => {
      if (!treeResponse.ok || !contentsResponse.ok) { setError("无法加载文件元数据。"); return; }
      const treePayload = await treeResponse.json() as { folders: Folder[] };
      const contentsPayload = await contentsResponse.json() as Contents;
      setTree(treePayload.folders); setContents(contentsPayload);
    });
  }, []);

  async function create(kind: "folder" | "document") {
    const name = window.prompt(kind === "folder" ? "新文件夹名称" : "新 Markdown 文档名称");
    if (!name) return;
    const response = await fetch(kind === "folder" ? "/api/metadata/folders" : "/api/metadata/documents", { body: JSON.stringify(kind === "folder" ? { name, parentId: folderId } : { kind: "markdown", mimeType: "text/markdown", name, parentId: folderId }), headers: { "Content-Type": "application/json" }, method: "POST" });
    if (!response.ok) { setError((await response.json().catch(() => ({ error: "创建失败" }))).error); return; }
    await load(folderId);
  }

  async function rename(kind: "folders" | "documents", id: string, currentName: string) {
    const name = window.prompt("新名称", currentName); if (!name || name === currentName) return;
    const response = await fetch(`/api/metadata/${kind}/${id}`, { body: JSON.stringify({ name }), headers: { "Content-Type": "application/json" }, method: "PATCH" });
    if (!response.ok) { setError((await response.json().catch(() => ({ error: "重命名失败" }))).error); return; } await load(folderId);
  }

  async function remove(kind: "folders" | "documents", id: string) {
    if (!window.confirm("确认移入回收站？")) return;
    const response = await fetch(`/api/metadata/${kind}/${id}`, { method: "DELETE" });
    if (!response.ok) { setError((await response.json().catch(() => ({ error: "删除失败" }))).error); return; } await load(folderId);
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
          <p aria-label="面包屑" className="crumb">
            文件{contents.breadcrumbs.map((crumb) => <span key={crumb.id}> / <button onClick={() => void load(crumb.id)} type="button">{crumb.name}</button></span>)}
          </p>
          <button className="button primary" onClick={() => void create("folder")} type="button">新建文件夹</button>
          <button className="button" onClick={() => void create("document")} type="button">新建 Markdown</button>
          <label className="visually-hidden" htmlFor="file-search">
            搜索文件
          </label>
          <input disabled id="file-search" placeholder="搜索将在 T09 接入" type="search" />
        </div>
        <div className="file-table" role="table">
          <div className="file-table-head" role="row">
            <span role="columnheader">名称</span>
            <span role="columnheader">修改时间</span>
            <span role="columnheader">大小</span>
          </div>
          {error ? <p className="login-error" role="alert">{error}</p> : null}
          {contents.folders.map((folder) => <div className="file-row" key={folder.id} role="row"><span role="cell">📁 <button onClick={() => void load(folder.id)} type="button">{folder.name}</button></span><span role="cell">—</span><span role="cell"><button onClick={() => void rename("folders", folder.id, folder.name)} type="button">重命名</button> <button onClick={() => void remove("folders", folder.id)} type="button">删除</button></span></div>)}
          {contents.documents.map((document) => <div className="file-row" key={document.id} role="row"><span role="cell">📝 {document.name}</span><span role="cell">{new Date(document.updatedAt).toLocaleString("zh-CN")}</span><span role="cell"><button onClick={() => void rename("documents", document.id, document.name)} type="button">重命名</button> <button onClick={() => void remove("documents", document.id)} type="button">删除</button></span></div>)}
          {!contents.folders.length && !contents.documents.length ? <div className="file-empty" role="row"><div role="cell"><strong>此文件夹为空</strong><p>创建文件夹或 Markdown 文档开始整理。</p></div></div> : null}
        </div>
      </div>
    </section>
  );
}
