"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Folder } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileTypeIcon } from "@/components/workspace/file-type-icon";
import { cn } from "@/lib/utils";

type TrashItem =
  | { type: "folder"; id: string; name: string; parentId: string | null; deletedAt: string; expiresAt: string }
  | { type: "document"; id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; folderId: string | null; deletedAt: string; expiresAt: string };

const headClass = "px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted";
const cellClass = "px-[18px] py-2.5 text-text-secondary";

function itemTypeLabel(item: TrashItem) {
  if (item.type === "folder") return "文件夹";
  if (item.kind === "pdf") return "PDF";
  if (item.kind === "image") return item.mimeType.replace("image/", "").toUpperCase();
  return "Markdown";
}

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
    <Card className="trash-view min-h-[calc(100vh-56px)] gap-0 overflow-hidden rounded-none border-x-0 border-t-0 border-b-0 py-0 shadow-none">
      <div className="flex min-h-14 flex-wrap items-center gap-2 border-b border-border-subtle px-[18px] py-2">
        <p className="mr-auto min-w-0 text-text-secondary">
          回收站
          <span className="trash-retention ml-2.5 text-xs text-text-muted">保留 {retentionDays} 天，到期自动永久删除</span>
        </p>
        <Button asChild size="sm" variant="outline">
          <Link className="no-underline" href="/files">返回文件库</Link>
        </Button>
      </div>
      {error ? (
        <Alert className="trash-error mx-4 my-2 w-auto" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow className="border-border-subtle hover:bg-transparent">
            <TableHead className={headClass}>名称</TableHead>
            <TableHead className={cn(headClass, "hidden sm:table-cell")}>类型</TableHead>
            <TableHead className={cn(headClass, "hidden md:table-cell")}>删除时间</TableHead>
            <TableHead className={cn(headClass, "hidden lg:table-cell")}>自动删除时间</TableHead>
            <TableHead className={headClass}>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow className="trash-row border-border-subtle hover:bg-surface-hover" key={`${item.type}-${item.id}`}>
              <TableCell className={cn(cellClass, "whitespace-normal text-text-primary")}><span className="inline-flex items-center gap-1.5">{item.type === "folder" ? <Folder aria-hidden="true" className="size-4 text-file-folder" /> : <FileTypeIcon kind={item.kind} size={18} />}{item.name}</span></TableCell>
              <TableCell className={cn(cellClass, "hidden sm:table-cell")}><Badge variant="outline">{itemTypeLabel(item)}</Badge></TableCell>
              <TableCell className={cn(cellClass, "hidden md:table-cell")}>{new Date(item.deletedAt).toLocaleString("zh-CN")}</TableCell>
              <TableCell className={cn(cellClass, "hidden lg:table-cell")}>{new Date(item.expiresAt).toLocaleString("zh-CN")}</TableCell>
              <TableCell className={cellClass}>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={busyId === item.id} onClick={() => void restore(item)} size="xs" type="button" variant="outline">恢复</Button>
                  <Button disabled={busyId === item.id} onClick={() => void remove(item)} size="xs" type="button" variant="destructive">永久删除</Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
          {!isLoading && items.length === 0 ? (
            <TableRow className="border-border-subtle hover:bg-transparent">
              <TableCell className="h-[240px] whitespace-normal px-[18px] text-center" colSpan={5}>
                <strong className="block text-text-primary">回收站为空</strong>
                <p className="mx-auto mt-1.5 max-w-[340px] text-sm leading-relaxed text-text-secondary">删除的文件和文件夹会在这里保留 {retentionDays} 天。</p>
              </TableCell>
            </TableRow>
          ) : null}
          {isLoading && items.length === 0 ? (
            <TableRow className="border-border-subtle hover:bg-transparent">
              <TableCell className={cn(cellClass, "whitespace-normal")} colSpan={5}><p className="m-0 text-text-secondary" role="status">正在加载回收站…</p></TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </Card>
  );
}
