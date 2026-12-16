"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

type WorkspaceView = "overview" | "files" | "editor" | "preview" | "trash";

const navigation: ReadonlyArray<{ href: string; label: string; view: WorkspaceView }> = [
  { href: "/", label: "概览", view: "overview" },
  { href: "/files", label: "文件", view: "files" },
  { href: "/editor", label: "编辑器", view: "editor" },
  { href: "/preview", label: "预览", view: "preview" },
  { href: "/trash", label: "回收站", view: "trash" },
];

export function WorkspaceShell({
  children,
  username,
}: Readonly<{ children: ReactNode; username: string }>) {
  const router = useRouter();
  const pathname = usePathname();
  const activeView = navigation.find((item) => item.href === pathname)?.view ?? "overview";
  const [isLoading, setIsLoading] = useState(true);
  const isFlush = activeView !== "overview";

  useEffect(() => {
    const finishLoading = () => setIsLoading(false);

    if (document.readyState === "complete") {
      finishLoading();
      return undefined;
    }

    window.addEventListener("load", finishLoading, { once: true });
    return () => window.removeEventListener("load", finishLoading);
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className={cn("workspace-shell", isFlush && "is-flush")}>
      {isLoading ? (
        <div className="fixed inset-0 z-[100] grid place-content-center justify-items-center gap-[15px] bg-background text-text-secondary" role="status" aria-live="polite">
          <Image alt="" height={96} loading="eager" src="/brand/nexora-loader.svg" unoptimized width={96} />
          <span>正在打开个人工作空间…</span>
        </div>
      ) : null}

      <header className="topbar">
        <Link className="mr-4 flex h-full w-[227px] shrink-0 items-center max-[1150px]:mr-[18px] max-[1150px]:w-auto max-[760px]:mr-2" href="/" aria-label="Nexora 首页">
          <Image
            alt="Nexora"
            className="block h-8 w-auto max-[760px]:w-8 max-[760px]:object-cover max-[760px]:object-left"
            height={32}
            priority
            src="/brand/nexora-logo-dark.svg"
            unoptimized
            width={102}
          />
        </Link>

        <nav className="flex h-full items-stretch gap-1" aria-label="主导航">
          {navigation.map((item) => (
            <Link
              aria-current={item.view === activeView ? "page" : undefined}
              className={cn(
                "inline-flex h-full items-center border-b-2 border-transparent px-[13px] text-text-secondary no-underline transition-colors hover:bg-surface-hover hover:text-text-primary max-[760px]:px-[7px] max-[760px]:text-xs",
                item.view === activeView && "border-primary text-primary hover:text-primary",
              )}
              href={item.href}
              key={item.view}
              prefetch={true}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          <kbd className="rounded-[5px] border border-border-default px-2 py-1.5 font-mono text-xs text-text-muted max-[760px]:hidden">⌘ K</kbd>
          <Button className="font-semibold max-[760px]:hidden" disabled type="button">
            <Plus aria-hidden="true" />
            新建
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-label="打开账户菜单"
                className="size-8 rounded-full p-0"
                size="icon"
                variant="ghost"
              >
                <Avatar className="size-[29px] border-2 border-primary bg-primary-subtle">
                  <AvatarFallback className="bg-primary-subtle font-mono text-[11px] font-bold text-primary">
                    {username.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[260px]">
              <DropdownMenuLabel className="flex flex-col gap-0.5">
                <span className="font-semibold text-text-primary">{username}</span>
                <span className="text-xs font-normal text-text-secondary">个人工作空间</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <div className="px-2 py-2 text-xs text-text-secondary">
                存储空间
                <strong className="mt-1 block font-semibold text-text-primary">将在连接数据后显示</strong>
                <Progress aria-label="尚无存储用量数据" className="mt-2 h-1.5 bg-surface-overlay" value={0} />
              </div>
              <DropdownMenuItem disabled>设置（即将推出）</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleLogout()}>退出登录</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <main className="workspace-content">
        <div className={cn("workspace-view", isFlush && "workspace-view--flush")}>{children}</div>
      </main>
    </div>
  );
}
