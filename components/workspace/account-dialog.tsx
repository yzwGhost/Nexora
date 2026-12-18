"use client";

import { useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AccountProfile = { username: string; avatarUrl: string | null };

export function AccountDialog({
  user,
  onClose,
  onUpdated,
}: Readonly<{ user: AccountProfile; onClose: () => void; onUpdated: (profile: AccountProfile) => void }>) {
  const [username, setUsername] = useState(user.username);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState<"password" | "username" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function sendUpdate(section: "password" | "username", payload: Record<string, unknown>) {
    setPending(section);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/account", {
        body: JSON.stringify(payload),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; user?: AccountProfile };
      if (!response.ok || !data.user) {
        setError(data.error ?? "更新失败，请稍后重试。");
        return null;
      }
      onUpdated(data.user);
      return data.user;
    } catch {
      setError("网络异常，请稍后重试。");
      return null;
    } finally {
      setPending(null);
    }
  }

  async function saveUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) {
      setError("用户名不能为空。");
      return;
    }
    const result = await sendUpdate("username", { username: trimmed });
    if (result) {
      setUsername(result.username);
      setMessage("用户名已更新，下次登录请使用新用户名。");
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentPassword) {
      setError("请输入当前密码。");
      return;
    }
    if (newPassword.length < 8) {
      setError("新密码至少需要 8 位。");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("两次输入的新密码不一致。");
      return;
    }
    const result = await sendUpdate("password", { currentPassword, newPassword });
    if (result) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage("密码已更新，下次登录请使用新密码。");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-border-default bg-surface-elevated sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>个人空间</DialogTitle>
          <DialogDescription>管理用户名和登录密码。</DialogDescription>
        </DialogHeader>
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
        {message ? <Alert role="status"><AlertDescription>{message}</AlertDescription></Alert> : null}
        <form className="grid gap-3 rounded-lg border border-border-subtle p-4" onSubmit={(event) => void saveUsername(event)}>
          <h2 className="text-sm font-semibold text-text-primary">用户名</h2>
          <div className="grid gap-2">
            <Label htmlFor="account-username">用户名</Label>
            <Input autoComplete="username" className="bg-background" id="account-username" onChange={(event) => setUsername(event.currentTarget.value)} required value={username} />
          </div>
          <Button className="justify-self-start" disabled={pending !== null || username.trim() === user.username} size="sm" type="submit">{pending === "username" ? "保存中…" : "保存用户名"}</Button>
        </form>
        <form className="grid gap-3 rounded-lg border border-border-subtle p-4" onSubmit={(event) => void changePassword(event)}>
          <h2 className="text-sm font-semibold text-text-primary">修改密码</h2>
          <div className="grid gap-2">
            <Label htmlFor="account-current-password">当前密码</Label>
            <Input autoComplete="current-password" className="bg-background" id="account-current-password" onChange={(event) => setCurrentPassword(event.currentTarget.value)} required type="password" value={currentPassword} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="account-new-password">新密码</Label>
            <Input autoComplete="new-password" className="bg-background" id="account-new-password" minLength={8} onChange={(event) => setNewPassword(event.currentTarget.value)} required type="password" value={newPassword} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="account-confirm-password">确认新密码</Label>
            <Input autoComplete="new-password" className="bg-background" id="account-confirm-password" minLength={8} onChange={(event) => setConfirmPassword(event.currentTarget.value)} required type="password" value={confirmPassword} />
          </div>
          <Button className="justify-self-start" disabled={pending !== null} size="sm" type="submit">{pending === "password" ? "修改中…" : "修改密码"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
