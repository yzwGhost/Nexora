"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileTypeIcon } from "@/components/workspace/file-type-icon";
import { cn } from "@/lib/utils";

type TrashItem =
  | { type: "folder"; id: string; name: string; parentId: string | null; deletedAt: string; expiresAt: string }
  | { type: "document"; id: string; name: string; kind: "image" | "markdown" | "pdf"; mimeType: string; sizeBytes: number; folderId: string | null; deletedAt: string; expiresAt: string };

const headClass = "px-[18px] py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-text-muted";
const cellClass = "px-[18px] py-2.5 text-text-secondary";
const MIN_DELETE_LOADING_MS = 600;

function waitForMinimumLoading(startedAt: number) {
  const remaining = MIN_DELETE_LOADING_MS - (Date.now() - startedAt);
  return remaining > 0 ? new Promise<void>((resolve) => window.setTimeout(resolve, remaining)) : Promise.resolve();
}

function itemTypeLabel(item: TrashItem) {
  if (item.type === "folder") return "文件夹";
  if (item.kind === "pdf") return "PDF";
  if (item.kind === "image") return item.mimeType.replace("image/", "").toUpperCase();
  return "Markdown";
}

function itemKey(item: TrashItem) {
  return `${item.type}:${item.id}`;
}

export function TrashView() {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<TrashItem | null>(null);
  const [isBatchDeleteOpen, setIsBatchDeleteOpen] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/trash", { cache: "no-store" });
      const data = await response.json().catch(() => ({ error: "无法加载回收站" })) as { error?: string; items?: TrashItem[]; retentionDays?: number };
      if (!response.ok || !Array.isArray(data.items)) throw new Error(data.error ?? "无法加载回收站");
      setItems(data.items);
      setSelectedKeys((current) => new Set([...current].filter((key) => data.items!.some((item) => itemKey(item) === key))));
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

  function toggleSelected(key: string, checked: boolean) {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (checked) next.add(key); else next.delete(key);
      return next;
    });
  }

  function toggleSelectAll(checked: boolean) {
    setSelectedKeys(checked ? new Set(items.map(itemKey)) : new Set());
  }

  async function restore(item: TrashItem) {
    if (pendingAction) return;
    setPendingAction("正在恢复…");
    setError(null);
    try {
      const response = await fetch(`/api/trash/${item.type}/${encodeURIComponent(item.id)}`, { body: JSON.stringify({ action: "restore" }), headers: { "Content-Type": "application/json" }, method: "POST" });
      const data = await response.json().catch(() => ({ error: "恢复失败" })) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "恢复失败");
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "恢复失败");
    } finally {
      setPendingAction(null);
    }
  }

  async function remove(item: TrashItem) {
    if (pendingAction) return;
    const startedAt = Date.now();
    setPendingAction("正在永久删除…");
    setError(null);
    try {
      const response = await fetch(`/api/trash/${item.type}/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({ error: "永久删除失败" })) as { error?: string };
      if (!response.ok) throw new Error(data.error || "永久删除失败");
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "永久删除失败");
    } finally {
      await waitForMinimumLoading(startedAt);
      setPendingAction(null);
    }
  }

  async function removeSelected() {
    if (pendingAction || selectedKeys.size === 0) return;
    const targets = items.filter((item) => selectedKeys.has(itemKey(item)));
    if (targets.length === 0) { setSelectedKeys(new Set()); return; }
    const startedAt = Date.now();
    setPendingAction(`正在删除 ${targets.length} 项…`);
    setError(null);
    try {
      const results = await Promise.allSettled(targets.map(async (item) => {
        const response = await fetch(`/api/trash/${item.type}/${encodeURIComponent(item.id)}`, { method: "DELETE" });
        const data = await response.json().catch(() => ({ error: "永久删除失败" })) as { error?: string };
        if (!response.ok) throw new Error(data.error || "永久删除失败");
      }));
      const failedCount = results.filter((result) => result.status === "rejected").length;
      setSelectedKeys(new Set());
      await load();
      if (failedCount > 0) setError(`有 ${failedCount} 项删除失败，请重试。`);
    } finally {
      await waitForMinimumLoading(startedAt);
      setPendingAction(null);
    }
  }

  const isMutating = pendingAction !== null;
  const isBusy = isLoading || isMutating;
  const allSelected = items.length > 0 && items.every((item) => selectedKeys.has(itemKey(item)));
  const someSelected = items.some((item) => selectedKeys.has(itemKey(item)));
  const busyLabel = pendingAction ?? "正在加载回收站…";

  return (
    <Card className="trash-view min-h-[calc(100vh-78px)] gap-0 overflow-hidden rounded-none border-x-0 border-t-0 border-b-0 py-0 shadow-none">
      <div className="flex min-h-14 flex-wrap items-center gap-2 border-b border-border-subtle px-[18px] py-2">
        <p className="mr-auto min-w-0 text-text-secondary">
          回收站
          <span className="trash-retention ml-2.5 text-xs text-text-muted">保留 {retentionDays} 天，到期自动永久删除</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {selectedKeys.size > 0 ? <span className="text-xs text-text-secondary">已选 {selectedKeys.size} 项</span> : null}
          <Button disabled={selectedKeys.size === 0 || isMutating} onClick={() => setIsBatchDeleteOpen(true)} size="sm" type="button" variant="destructive">
            批量删除
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link className="no-underline" href="/files">返回文件库</Link>
          </Button>
        </div>
      </div>
      {error ? (
        <Alert className="trash-error mx-4 my-2 w-auto" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="relative">
        <Table>
          <TableHeader>
            <TableRow className="border-border-subtle hover:bg-transparent">
              <TableHead className="w-10 px-[18px] py-2">
                <Checkbox
                  aria-label="全选回收站条目"
                  checked={allSelected ? true : someSelected ? "indeterminate" : false}
                  disabled={items.length === 0 || isMutating}
                  onCheckedChange={(checked) => toggleSelectAll(checked === true)}
                />
              </TableHead>
              <TableHead className={headClass}>名称</TableHead>
              <TableHead className={cn(headClass, "hidden sm:table-cell")}>类型</TableHead>
              <TableHead className={cn(headClass, "hidden md:table-cell")}>删除时间</TableHead>
              <TableHead className={cn(headClass, "hidden lg:table-cell")}>自动删除时间</TableHead>
              <TableHead className={headClass}>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow className="trash-row border-border-subtle hover:bg-surface-hover" key={itemKey(item)} data-state={selectedKeys.has(itemKey(item)) ? "selected" : undefined}>
                <TableCell className="px-[18px] py-2.5">
                  <Checkbox
                    aria-label={`选择 ${item.name}`}
                    checked={selectedKeys.has(itemKey(item))}
                    disabled={isMutating}
                    onCheckedChange={(checked) => toggleSelected(itemKey(item), checked === true)}
                  />
                </TableCell>
                <TableCell className={cn(cellClass, "whitespace-normal text-text-primary")}>
                  <span className="inline-flex items-center gap-1.5"><FileTypeIcon kind={item.type === "folder" ? "file" : item.kind} size={18} />{item.name}</span>
                </TableCell>
                <TableCell className={cn(cellClass, "hidden sm:table-cell")}><Badge variant="outline">{itemTypeLabel(item)}</Badge></TableCell>
                <TableCell className={cn(cellClass, "hidden md:table-cell")}>{new Date(item.deletedAt).toLocaleString("zh-CN")}</TableCell>
                <TableCell className={cn(cellClass, "hidden lg:table-cell")}>{new Date(item.expiresAt).toLocaleString("zh-CN")}</TableCell>
                <TableCell className={cellClass}>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={isMutating} onClick={() => void restore(item)} size="xs" type="button" variant="outline">恢复</Button>
                    <Button disabled={isMutating} onClick={() => setDeleteTarget(item)} size="xs" type="button" variant="destructive">永久删除</Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {!isLoading && items.length === 0 ? (
              <TableRow className="border-border-subtle hover:bg-transparent">
                <TableCell className="h-[240px] whitespace-normal px-[18px] text-center" colSpan={6}>
                  <strong className="block text-text-primary">回收站为空</strong>
                  <p className="mx-auto mt-1.5 max-w-[340px] text-sm leading-relaxed text-text-secondary">删除的文件和文件夹会在这里保留 {retentionDays} 天。</p>
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
        {isBusy ? (
          <div className="absolute inset-0 z-20 grid place-items-center bg-background/60 backdrop-blur-[1px]" role="status" aria-live="polite">
            <div className="flex flex-col items-center gap-2.5 rounded-xl border border-border-default bg-surface-elevated/95 px-6 py-4 text-sm text-text-secondary shadow-lg">
              <Image alt="" height={64} loading="eager" src="/brand/nexora-loader.svg" unoptimized width={64} />
              <span>{busyLabel}</span>
            </div>
          </div>
        ) : null}
      </div>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent className="border-border-default bg-surface-elevated">
          <AlertDialogHeader>
            <AlertDialogTitle>永久删除？</AlertDialogTitle>
            <AlertDialogDescription>{deleteTarget ? `确认永久删除“${deleteTarget.name}”？此操作无法撤销。` : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteTarget) { const target = deleteTarget; setDeleteTarget(null); void remove(target); } }} variant="destructive">确认永久删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isBatchDeleteOpen} onOpenChange={(open) => { if (!open) setIsBatchDeleteOpen(false); }}>
        <AlertDialogContent className="border-border-default bg-surface-elevated">
          <AlertDialogHeader>
            <AlertDialogTitle>批量永久删除？</AlertDialogTitle>
            <AlertDialogDescription>确认永久删除选中的 {selectedKeys.size} 项？此操作无法撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setIsBatchDeleteOpen(false); void removeSelected(); }} variant="destructive">确认批量删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
