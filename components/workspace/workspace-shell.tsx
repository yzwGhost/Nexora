"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { LogOut, Power, Trash2 } from "lucide-react";

import { LetterGlitchBackdrop } from "@/components/letter-glitch-backdrop";
import { ThemeToggle } from "@/components/theme-toggle";
import { AccountDialog } from "@/components/workspace/account-dialog";
import { WorkspaceAccountContext } from "@/components/workspace/account-context";
import { cn } from "@/lib/utils";

type WorkspaceView = "overview" | "files" | "images";
type AccountProfile = { avatarUrl: string | null; username: string };

const navigation: ReadonlyArray<{ href: string; label: string; view: WorkspaceView }> = [
  { href: "/", label: "概览", view: "overview" },
  { href: "/files", label: "文件", view: "files" },
  { href: "/images", label: "图片库", view: "images" },
];

export function WorkspaceShell({
  avatarUrl,
  children,
  username,
}: Readonly<{ avatarUrl: string | null; children: ReactNode; username: string }>) {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<AccountProfile>({ avatarUrl, username });
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [isLeaving, startLeaving] = useTransition();
  const actionsRef = useRef<HTMLDivElement>(null);
  const activeView = navigation.find((item) => item.href === pathname)?.view ?? (pathname.startsWith("/images") ? "images" : pathname.startsWith("/files") ? "files" : "overview");
  const [isLoading, setIsLoading] = useState(true);
  const isFlush = pathname !== "/";
  const isImages = pathname.startsWith("/images");
  const accountValue = useMemo(() => ({ openAccount: () => setIsAccountOpen(true), profile, setProfile }), [profile]);

  function handleNavigate(event: ReactMouseEvent<HTMLAnchorElement>, href: string) {
    if (href === pathname || isLeaving) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    startLeaving(() => router.push(href));
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  useEffect(() => {
    if (!isActionsOpen) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      if (!actionsRef.current?.contains(event.target as Node)) setIsActionsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsActionsOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isActionsOpen]);

  useEffect(() => {
    const finishLoading = () => setIsLoading(false);

    if (document.readyState === "complete") {
      finishLoading();
      return undefined;
    }

    window.addEventListener("load", finishLoading, { once: true });
    return () => window.removeEventListener("load", finishLoading);
  }, []);

  return (
    <div className={cn("workspace-shell relative isolate", isFlush && "is-flush", isImages && "is-images")}>
      <ThemeToggle />
      <LetterGlitchBackdrop />
      {isLoading ? (
        <div className="fixed inset-0 z-[100] grid place-content-center justify-items-center gap-[15px] bg-background text-text-secondary" role="status" aria-live="polite">
          <Image alt="" height={96} loading="eager" src="/brand/nexora-loader.svg" unoptimized width={96} />
          <span>正在打开个人工作空间…</span>
        </div>
      ) : null}

      <div className="float-nav">
        <Link aria-label="Nexora 首页" className="float-nav-brand" href="/">
          <span className="inline-flex items-center">
            <Image
              alt="Nexora"
              className="hidden h-[26px] w-auto dark:block"
              height={26}
              priority
              src="/brand/nexora-logo-dark.svg"
              unoptimized
              width={83}
            />
            <Image
              alt="Nexora"
              className="block h-[26px] w-auto dark:hidden"
              height={26}
              priority
              src="/brand/nexora-logo-light.svg"
              unoptimized
              width={83}
            />
          </span>
        </Link>
        <span aria-hidden="true" className="float-nav-sep" />
        <nav aria-label="主导航" className="float-nav-tabs">
          {navigation.map((item) => (
            <Link
              aria-current={item.view === activeView ? "page" : undefined}
              className={cn("float-nav-tab", item.view === activeView && "is-active")}
              href={item.href}
              key={item.view}
              onClick={(event) => handleNavigate(event, item.href)}
              prefetch={true}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <main className="workspace-content">
        <div
          className={cn("workspace-view", isFlush && "workspace-view--flush", isLeaving && "is-leaving")}
          key={pathname}
        >
          <WorkspaceAccountContext.Provider value={accountValue}>{children}</WorkspaceAccountContext.Provider>
        </div>
      </main>

      <div className="group fixed right-6 bottom-6 z-40 flex flex-col-reverse items-end gap-2.5" ref={actionsRef}>
        <button
          aria-controls="workspace-actions"
          aria-expanded={isActionsOpen}
          aria-label="更多操作"
          className="grid size-12 place-items-center rounded-full border border-border-default bg-surface-elevated text-primary shadow-[var(--shadow-float)] transition-[transform,border-color,background-color,color] duration-200 hover:scale-105 hover:border-primary/50 hover:bg-primary-subtle focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          onClick={() => setIsActionsOpen((open) => !open)}
          type="button"
        >
          <Power aria-hidden="true" className="size-5" />
        </button>
        <div
          className={cn(
            "flex flex-col items-end gap-2.5 transition-all duration-200",
            isActionsOpen
              ? "pointer-events-auto visible translate-y-0 opacity-100"
              : "pointer-events-none invisible translate-y-3 opacity-0 group-hover:pointer-events-auto group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100",
          )}
          id="workspace-actions"
        >
          <Link
            aria-current={pathname === "/trash" ? "page" : undefined}
            aria-label="回收站"
            className={cn(
              "grid size-12 place-items-center rounded-full border border-border-default bg-surface-elevated text-text-secondary shadow-[var(--shadow-float)] transition-[transform,border-color,background-color,color] duration-200 hover:scale-105 hover:border-primary/50 hover:bg-primary-subtle hover:text-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              pathname === "/trash" && "border-primary/50 bg-primary-subtle text-primary",
            )}
            data-trash-button
            href="/trash"
            title="回收站"
          >
            <Trash2 aria-hidden="true" className="size-5" />
          </Link>
          <button
            aria-label="退出登录"
            className="grid size-12 place-items-center rounded-full border border-border-default bg-surface-elevated text-text-secondary shadow-[var(--shadow-float)] transition-[transform,border-color,background-color,color] duration-200 hover:scale-105 hover:border-error/50 hover:bg-error-background hover:text-error focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            onClick={() => void handleLogout()}
            title="退出登录"
            type="button"
          >
            <LogOut aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>

      {isAccountOpen ? (
        <AccountDialog
          onClose={() => setIsAccountOpen(false)}
          onUpdated={(next) => {
            setProfile(next);
            router.refresh();
          }}
          user={profile}
        />
      ) : null}
    </div>
  );
}
