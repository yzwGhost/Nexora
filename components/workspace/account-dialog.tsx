"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { UserRound } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AccountProfile = { username: string; avatarUrl: string | null };

const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;
const AVATAR_PIXEL_SIZE = 256;

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("无法读取图片文件。"));
    reader.readAsDataURL(file);
  });
}

async function createAvatarDataUrl(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("请选择 PNG、JPG、WEBP 或 GIF 图片。");
  if (file.size > MAX_AVATAR_FILE_BYTES) throw new Error("图片不能超过 5MB。");
  const dataUrl = await readFileAsDataUrl(file);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("无法解析该图片。"));
    image.src = dataUrl;
  });
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_PIXEL_SIZE;
  canvas.height = AVATAR_PIXEL_SIZE;
  const context = canvas.getContext("2d");
  if (!context) return dataUrl;
  const scale = Math.max(AVATAR_PIXEL_SIZE / image.width, AVATAR_PIXEL_SIZE / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  context.drawImage(image, (AVATAR_PIXEL_SIZE - width) / 2, (AVATAR_PIXEL_SIZE - height) / 2, width, height);
  return canvas.toDataURL("image/webp", 0.85);
}

export function AccountDialog({
  user,
  onClose,
  onUpdated,
}: Readonly<{ user: AccountProfile; onClose: () => void; onUpdated: (profile: AccountProfile) => void }>) {
  const [username, setUsername] = useState(user.username);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user.avatarUrl);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState<"avatar" | "password" | "username" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const displayName = username.trim() || user.username;

  async function sendUpdate(section: "avatar" | "password" | "username", payload: Record<string, unknown>) {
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

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setError(null);
    setMessage(null);
    try {
      setAvatarPreview(await createAvatarDataUrl(file));
    } catch (avatarError) {
      setError(avatarError instanceof Error ? avatarError.message : "无法读取图片文件。");
    }
  }

  async function saveAvatar() {
    if (!avatarPreview) return;
    const result = await sendUpdate("avatar", { avatarUrl: avatarPreview });
    if (result) {
      setAvatarPreview(result.avatarUrl);
      setMessage("头像已更新。");
    }
  }

  async function removeAvatar() {
    const result = await sendUpdate("avatar", { avatarUrl: null });
    if (result) {
      setAvatarPreview(null);
      setMessage("头像已移除。");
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
          <DialogDescription>管理头像、用户名和登录密码。</DialogDescription>
        </DialogHeader>
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
        {message ? <Alert role="status"><AlertDescription>{message}</AlertDescription></Alert> : null}
        <section aria-label="头像设置" className="grid gap-3 rounded-lg border border-border-subtle p-4">
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-text-primary"><UserRound aria-hidden="true" className="size-4" />头像</h2>
          <div className="flex items-center gap-4">
            <Avatar className="size-16 border-2 border-primary bg-primary-subtle">
              {avatarPreview ? <AvatarImage alt="头像预览" src={avatarPreview} /> : null}
              <AvatarFallback className="bg-primary-subtle font-mono text-lg font-bold text-primary">{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex flex-wrap items-center gap-2">
              <input accept="image/png,image/jpeg,image/webp,image/gif" className="visually-hidden" id="account-avatar" onChange={(event) => void handleAvatarChange(event)} ref={avatarInputRef} type="file" />
              <Button disabled={pending !== null} onClick={() => avatarInputRef.current?.click()} size="sm" type="button" variant="outline">选择图片</Button>
              <Button disabled={pending !== null || !avatarPreview || avatarPreview === user.avatarUrl} onClick={() => void saveAvatar()} size="sm" type="button">{pending === "avatar" ? "保存中…" : "保存头像"}</Button>
              {avatarPreview ? <Button disabled={pending !== null} onClick={() => void removeAvatar()} size="sm" type="button" variant="ghost">移除</Button> : null}
            </div>
          </div>
          <p className="text-xs text-text-muted">支持 PNG、JPG、WEBP、GIF，保存时会自动裁剪为 256×256。</p>
        </section>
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
