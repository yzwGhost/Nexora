"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { LetterGlitchBackdrop } from "@/components/letter-glitch-backdrop";
import { AccountDialog } from "@/components/workspace/account-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StorageUsageSummary } from "@/components/workspace/storage-usage-summary";
import { cn } from "@/lib/utils";

type WorkspaceView = "overview" | "files";
type AccountProfile = { avatarUrl: string | null; username: string };
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const navigation: ReadonlyArray<{ href: string; label: string; view: WorkspaceView }> = [
  { href: "/", label: "概览", view: "overview" },
  { href: "/files", label: "文件", view: "files" },
];

function ProfileAvatar({ profile }: Readonly<{ profile: AccountProfile }>) {
  return (
    <Avatar className="size-full bg-primary-subtle">
      {profile.avatarUrl ? <AvatarImage alt={profile.username} src={profile.avatarUrl} /> : null}
      <AvatarFallback className="bg-primary-subtle font-mono text-sm font-bold text-primary">
        {profile.username.slice(0, 1).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

export function WorkspaceShell({
  avatarUrl,
  children,
  username,
}: Readonly<{ avatarUrl: string | null; children: ReactNode; username: string }>) {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<{ avatarUrl: string | null; username: string }>({ avatarUrl, username });
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isAccountHovered, setIsAccountHovered] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const accountPanelRef = useRef<HTMLDivElement>(null);
  const activeView = navigation.find((item) => item.href === pathname)?.view ?? "overview";
  const [isLoading, setIsLoading] = useState(true);
  const isFlush = pathname !== "/";

  useEffect(() => {
    const finishLoading = () => setIsLoading(false);

    if (document.readyState === "complete") {
      finishLoading();
      return undefined;
    }

    window.addEventListener("load", finishLoading, { once: true });
    return () => window.removeEventListener("load", finishLoading);
  }, []);

  const closeAccountMenu = useCallback((restoreFocus = false) => {
    setIsAccountMenuOpen(false);
    if (restoreFocus) accountTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!isAccountMenuOpen) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (accountPanelRef.current?.contains(target) || accountTriggerRef.current?.contains(target)) return;
      closeAccountMenu(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      closeAccountMenu(true);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    accountPanelRef.current?.focus();
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeAccountMenu, isAccountMenuOpen]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className={cn("workspace-shell relative isolate", isFlush && "is-flush")}>
      <LetterGlitchBackdrop />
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
          <motion.button
            animate={{ opacity: isAccountMenuOpen ? 0 : 1, scale: isAccountMenuOpen ? 0.95 : 1 }}
            aria-controls="account-menu"
            aria-expanded={isAccountMenuOpen}
            aria-haspopup="menu"
            aria-label="打开账户菜单"
            className={cn(
              "flex h-11 items-center gap-2.5 rounded-full border border-transparent bg-transparent px-1.5 text-text-primary outline-none transition-[background-color,border-color] duration-200 hover:border-primary/25 hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
              isAccountMenuOpen && "pointer-events-none",
            )}
            onClick={() => setIsAccountMenuOpen((open) => !open)}
            onHoverEnd={() => setIsAccountHovered(false)}
            onHoverStart={() => setIsAccountHovered(true)}
            ref={accountTriggerRef}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2, ease: EASE_OUT }}
            type="button"
          >
            <motion.span
              animate={{
                scale: isAccountHovered && !prefersReducedMotion ? 1.1 : 1,
                boxShadow: isAccountHovered
                  ? "0 0 0 4px rgba(250,178,131,0.12), 0 0 20px rgba(250,178,131,0.45)"
                  : "0 4px 12px rgba(0,0,0,0.3)",
              }}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-[conic-gradient(from_200deg,var(--primary),#FFE4CC,var(--accent),var(--primary))] p-0.5"
              transition={prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 22 }}
            >
              <ProfileAvatar profile={profile} />
            </motion.span>
            <motion.span
              animate={{ color: isAccountHovered ? "#FFFFFF" : "#EEEEEE" }}
              className="text-sm font-medium tracking-[0.1px] max-[520px]:hidden"
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2 }}
            >
              {profile.username}
            </motion.span>
            <motion.span
              animate={{ rotate: isAccountMenuOpen ? 180 : 0 }}
              aria-hidden="true"
              className="inline-flex text-text-muted"
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2 }}
            >
              <ChevronDown className="size-3.5" />
            </motion.span>
          </motion.button>
        </div>
      </header>

      <AnimatePresence>
        {isAccountMenuOpen ? (
          <motion.div
            key="account-menu"
            animate="visible"
            aria-label="账户菜单"
            className="fixed top-0 right-0 z-50 w-[320px] max-w-full overflow-hidden rounded-b-[18px] border-x border-b border-border-default bg-surface shadow-[0_30px_60px_-22px_rgba(0,0,0,0.55)]"
            exit="exit"
            id="account-menu"
            initial={prefersReducedMotion ? false : "hidden"}
            ref={accountPanelRef}
            role="menu"
            style={{ transformOrigin: "top right" }}
            tabIndex={-1}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.24, ease: EASE_OUT }}
            variants={{
              hidden: { opacity: 0, y: -10, scaleY: 0.97 },
              visible: { opacity: 1, y: 0, scaleY: 1 },
              exit: { opacity: 0, y: -8, scaleY: 0.97 },
            }}
          >
            <motion.div
              className="flex h-[72px] items-center gap-2.5 border-b border-border-default px-5"
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.28, ease: EASE_OUT }}
              variants={{
                hidden: { opacity: 0, x: 120 },
                visible: { opacity: 1, x: 0 },
                exit: { opacity: 0, x: 120 },
              }}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[conic-gradient(from_200deg,var(--primary),#FFE4CC,var(--accent),var(--primary))] p-0.5">
                <ProfileAvatar profile={profile} />
              </span>
              <span className="min-w-0 truncate text-sm font-semibold text-text-primary">{profile.username}</span>
            </motion.div>
            <div className="border-b border-border-subtle px-3 py-1">
              <StorageUsageSummary />
            </div>
            <button
              className="flex w-full items-center justify-between border-b border-border-subtle px-5 py-3 text-left text-sm text-text-primary transition-colors hover:bg-primary-subtle hover:text-primary-hover focus-visible:bg-primary-subtle focus-visible:text-primary-hover focus-visible:outline-none"
              onClick={() => {
                closeAccountMenu(false);
                setIsAccountOpen(true);
              }}
              role="menuitem"
              type="button"
            >
              个人空间
              <span aria-hidden="true" className="text-text-muted">›</span>
            </button>
            <button
              className="flex w-full items-center px-5 py-3 text-left text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary focus-visible:bg-surface-hover focus-visible:text-text-primary focus-visible:outline-none"
              onClick={() => {
                closeAccountMenu(false);
                void handleLogout();
              }}
              role="menuitem"
              type="button"
            >
              退出登录
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <main className="workspace-content">
        <div className={cn("workspace-view", isFlush && "workspace-view--flush")}>{children}</div>
      </main>

      <Link
        aria-current={pathname === "/trash" ? "page" : undefined}
        aria-label="回收站"
        className={cn(
          "fixed right-6 bottom-6 z-40 grid size-12 place-items-center rounded-full border border-border-default bg-surface-elevated text-primary shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-[transform,border-color,background-color,color] duration-200 hover:scale-105 hover:border-primary/50 hover:bg-primary-subtle focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          pathname === "/trash" && "border-primary/50 bg-primary-subtle",
        )}
        data-trash-button
        href="/trash"
      >
        <Trash2 aria-hidden="true" className="size-5" />
      </Link>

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
