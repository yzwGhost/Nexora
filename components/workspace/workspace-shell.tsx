"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { LogOut } from "lucide-react";

import { LetterGlitchBackdrop } from "@/components/letter-glitch-backdrop";
import { AccountDialog } from "@/components/workspace/account-dialog";
import { WorkspaceAccountContext } from "@/components/workspace/account-context";
import { cn } from "@/lib/utils";

type WorkspaceView = "home" | "warehouse" | "homestead";
type AccountProfile = { avatarUrl: string | null; username: string };

const navigation: ReadonlyArray<{ href: string; label: string; view: WorkspaceView }> = [
  { href: "/", label: "主页", view: "home" },
  { href: "/warehouse", label: "仓库", view: "warehouse" },
  { href: "/homestead", label: "家园", view: "homestead" },
];

function resolveActiveView(pathname: string): WorkspaceView {
  if (pathname === "/warehouse" || pathname.startsWith("/warehouse/")) return "warehouse";
  if (pathname === "/homestead" || pathname.startsWith("/homestead/")) return "homestead";
  return "home";
}

export function WorkspaceShell({
  avatarUrl,
  children,
  username,
}: Readonly<{ avatarUrl: string | null; children: ReactNode; username: string }>) {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<AccountProfile>({ avatarUrl, username });
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isLeaving, startLeaving] = useTransition();
  const [isLoading, setIsLoading] = useState(true);
  const activeView = resolveActiveView(pathname);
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
    const finishLoading = () => setIsLoading(false);

    if (document.readyState === "complete") {
      finishLoading();
      return undefined;
    }

    window.addEventListener("load", finishLoading, { once: true });
    return () => window.removeEventListener("load", finishLoading);
  }, []);

  return (
    <div className="workspace-shell relative isolate">
      <LetterGlitchBackdrop />
      {isLoading ? (
        <div className="fixed inset-0 z-[100] grid place-content-center justify-items-center gap-[15px] bg-background text-text-secondary" role="status" aria-live="polite">
          <Image alt="" height={96} loading="eager" src="/brand/nexora-loader.svg" unoptimized width={96} />
          <span>正在打开个人游戏空间…</span>
        </div>
      ) : null}

      <div className="float-nav">
        <Link aria-label="Nexora 首页" className="float-nav-brand" href="/">
          <Image
            alt="Nexora"
            className="block h-[26px] w-auto"
            height={26}
            priority
            src="/brand/nexora-logo-dark.svg"
            unoptimized
            width={83}
          />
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
        <div className={cn("workspace-view", isLeaving && "is-leaving")} key={pathname}>
          <WorkspaceAccountContext.Provider value={accountValue}>{children}</WorkspaceAccountContext.Provider>
        </div>
      </main>

      <button
        aria-label="退出登录"
        className="fixed right-6 bottom-6 z-40 grid size-12 place-items-center rounded-full border border-border-default bg-surface-elevated text-text-secondary shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-[transform,border-color,background-color,color] duration-200 hover:scale-105 hover:border-error/50 hover:bg-error-background hover:text-error focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        onClick={() => void handleLogout()}
        title="退出登录"
        type="button"
      >
        <LogOut aria-hidden="true" className="size-5" />
      </button>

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
