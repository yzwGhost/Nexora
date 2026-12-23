"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Camera, Pencil } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useWorkspaceAccount } from "@/components/workspace/account-context";
import { createAvatarDataUrl } from "@/lib/account/avatar";

export type GameSidebarStat = { label: string; value: number | string };

const actionButtonClass =
  "mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-border-default bg-surface px-4 text-[13px] font-medium text-text-primary transition-colors hover:border-border-strong hover:bg-surface-hover";

export function GameSidebar({
  description,
  stats,
}: Readonly<{ description: string; stats: readonly GameSidebarStat[] }>) {
  const { openAccount, profile, setProfile } = useWorkspaceAccount();
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const initial = profile.username.slice(0, 1).toUpperCase();

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || isUploadingAvatar) return;
    setIsUploadingAvatar(true);
    setAvatarError(null);
    try {
      const avatarUrl = await createAvatarDataUrl(file);
      const response = await fetch("/api/account", {
        body: JSON.stringify({ avatarUrl }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; user?: { avatarUrl: string | null; username: string } };
      if (!response.ok || !data.user) throw new Error(data.error ?? "头像上传失败，请稍后重试。");
      setProfile(data.user);
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : "头像上传失败，请稍后重试。");
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  return (
    <aside aria-label="个人资料" className="overview-sidebar">
      <button
        aria-label="修改头像"
        className="group relative mx-auto block w-[236px] max-w-full cursor-pointer rounded-full disabled:cursor-wait"
        disabled={isUploadingAvatar}
        onClick={() => avatarInputRef.current?.click()}
        type="button"
      >
        <span className="block aspect-square overflow-hidden rounded-full border-2 border-primary/50 bg-primary-subtle shadow-[0_12px_36px_rgba(0,0,0,0.5),0_0_0_6px_rgba(250,178,131,0.06)]">
          <Avatar className="size-full">
            {profile.avatarUrl ? <AvatarImage alt={profile.username} src={profile.avatarUrl} /> : null}
            <AvatarFallback className="bg-primary-subtle font-mono text-5xl font-bold text-primary">{initial}</AvatarFallback>
          </Avatar>
        </span>
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-content-center justify-items-center gap-1.5 rounded-full bg-black/65 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <Camera className="size-6" />
          <span className="text-xs font-medium">{isUploadingAvatar ? "上传中…" : "修改头像"}</span>
        </span>
      </button>
      <input
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="visually-hidden"
        id="game-avatar-input"
        onChange={(event) => void handleAvatarChange(event)}
        ref={avatarInputRef}
        type="file"
      />
      {avatarError ? <p className="mt-2 mb-0 text-center text-xs text-error" role="alert">{avatarError}</p> : null}
      <h1 className="mt-[18px] mb-0.5 text-[23px] leading-tight font-semibold tracking-[-0.2px] text-text-primary">{profile.username}</h1>
      <p className="m-0 text-sm font-light text-text-secondary">个人游戏空间</p>
      <p className="mt-3 mb-0 text-[12.5px] leading-[1.7] text-text-secondary">{description}</p>
      <button className={actionButtonClass} onClick={openAccount} type="button">
        <Pencil aria-hidden="true" className="size-3.5" />
        编辑资料
      </button>
      <div className="my-[22px] h-px bg-border-subtle" />
      <dl className="m-0 grid gap-3">
        {stats.map((stat) => (
          <div className="flex items-center justify-between gap-3 text-[12.5px] text-text-secondary" key={stat.label}>
            <dt className="m-0">{stat.label}</dt>
            <dd className="m-0 font-mono text-[12.5px] font-semibold text-text-primary">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
