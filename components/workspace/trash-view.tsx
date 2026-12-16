"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type TrashItem =
  | { type: "folder"; id: string; name: string; parentId: string | null; deletedAt: string; expiresAt: string }
  | { type: "document"; id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; folderId: string | null; deletedAt: string; expiresAt: string };

export function TrashView() {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/trash", { cache: "no-store" });
      const data = await response.json().catch(() => ({ error: "无法加载回收站" })) as { error?: string; items?: TrashItem[]; retentionDays?: number };
      if (!response.ok || !Array.isArray(data.items)) throw new Error(data.error ?? "无法加载回收站");
      setItems(data.items);
      if (typeof data.retentionDays === "number") setRetentionDays(data.retentionDays);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "无法加载回收站");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void load(); });
    return () => window.cancelAnimationFrame(frame);
  }, [load]);

  async function restore(item: TrashItem) {
    if (busyId) return;
    setBusyId(item.id);
    setError(null);
    try {
      const response = await fetch(`/api/trash/${item.type}/${encodeURIComponent(item.id)}`, { body: JSON.stringify({ action: "restore" }), headers: { "Content-Type": "application/json" }, method: "POST" });
      const data = await response.json().catch(() => ({ error: "恢复失败" })) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "恢复失败");
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "恢复失败");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(item: TrashItem) {
    if (busyId) return;
    if (!window.confirm(`确认永久删除“${item.name}”？此操作无法撤销。`)) return;
    setBusyId(item.id);
    setError(null);
    try {
      const response = await fetch(`/api/trash/${item.type}/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({ error: "永久删除失败" })) as { error?: string };
      if (!response.ok) throw new Error(data.error || "永久删除失败");
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "永久删除失败");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="回收站" className="panel trash-view">
      <div className="page-toolbar">
        <p className="crumb">回收站 <span className="trash-retention">保留 {retentionDays} 天，到期自动永久删除</span></p>
        <Link className="button" href="/files">返回文件库</Link>
      </div>
      {error ? <p className="login-error trash-error" role="alert">{error}</p> : null}
      <div className="file-table" role="table">
        <div className="file-table-head trash-head" role="row"><span role="columnheader">名称</span><span role="columnheader">类型</span><span role="columnheader">删除时间</span><span role="columnheader">自动删除时间</span><span role="columnheader">操作</span></div>
        {items.map((item) => (
          <div className="file-row trash-row" key={`${item.type}-${item.id}`} role="row">
            <span role="cell">{item.type === "folder" ? "📁" : "📝"} {item.name}</span>
            <span role="cell">{item.type === "folder" ? "文件夹" : item.kind === "pdf" ? "PDF" : item.kind === "image" ? item.mimeType.replace("image/", "").toUpperCase() : "Markdown"}</span>
            <span role="cell">{new Date(item.deletedAt).toLocaleString("zh-CN")}</span>
            <span role="cell">{new Date(item.expiresAt).toLocaleString("zh-CN")}</span>
            <span role="cell">
              <button disabled={busyId === item.id} onClick={() => void restore(item)} type="button">恢复</button>
              <button disabled={busyId === item.id} onClick={() => void remove(item)} type="button">永久删除</button>
            </span>
          </div>
        ))}
        {!isLoading && items.length === 0 ? <div className="file-empty" role="row"><div role="cell"><strong>回收站为空</strong><p>删除的文件和文件夹会在这里保留 {retentionDays} 天。</p></div></div> : null}
        {isLoading && items.length === 0 ? <p className="preview-status" role="status">正在加载回收站…</p> : null}
      </div>
    </section>
  );
}
