"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type WorkspaceView = "overview" | "files" | "editor" | "preview";

const navigation: ReadonlyArray<{ href: string; label: string; view: WorkspaceView }> = [
  { href: "/", label: "概览", view: "overview" },
  { href: "/files", label: "文件", view: "files" },
  { href: "/editor", label: "编辑器", view: "editor" },
  { href: "/preview", label: "预览", view: "preview" },
];

export function WorkspaceShell({
  children,
  username,
}: Readonly<{ children: ReactNode; username: string }>) {
  const router = useRouter();
  const pathname = usePathname();
  const activeView = navigation.find((item) => item.href === pathname)?.view ?? "overview";
  const [isLoading, setIsLoading] = useState(true);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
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
    <div className={`workspace-shell${isFlush ? " is-flush" : ""}`}>
      {isLoading ? (
        <div className="app-loader" role="status" aria-live="polite">
          <Image alt="" height={96} loading="eager" src="/brand/nexora-loader.svg" unoptimized width={96} />
          <span>正在打开个人工作空间…</span>
        </div>
      ) : null}

      <header className="topbar">
        <Link className="brand" href="/" aria-label="Nexora 首页">
          <Image alt="Nexora" height={32} priority src="/brand/nexora-logo-dark.svg" unoptimized width={102} />
        </Link>

        <nav className="topnav" aria-label="主导航">
          {navigation.map((item) => (
            <Link
              aria-current={item.view === activeView ? "page" : undefined}
              className={`nav-item${item.view === activeView ? " active" : ""}`}
              href={item.href}
              key={item.view}
              prefetch={true}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="top-actions">
          <kbd className="shortcut">⌘ K</kbd>
          <button className="button primary" type="button" disabled>
            <span aria-hidden="true" className="button-plus">+</span>
            新建
          </button>
          <div className="account">
            <button
              aria-expanded={isAccountMenuOpen}
              aria-haspopup="menu"
              aria-label="打开账户菜单"
              className="avatar-button"
              onClick={() => setIsAccountMenuOpen((isOpen) => !isOpen)}
              type="button"
            >
                <span aria-hidden="true" className="avatar">
                  {username.slice(0, 1).toUpperCase()}
              </span>
            </button>
            {isAccountMenuOpen ? (
              <div className="avatar-popover" role="menu">
                <div className="account-name">
                  {username}
                  <span>个人工作空间</span>
                </div>
                <div className="account-storage">
                  存储空间
                  <strong>将在连接数据后显示</strong>
                  <div aria-label="尚无存储用量数据" className="storage-bar" role="progressbar" />
                </div>
                <button disabled role="menuitem" type="button">
                  设置（即将推出）
                </button>
                <button onClick={handleLogout} role="menuitem" type="button">
                  退出登录
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="workspace-content">
        <div className={`workspace-view${isFlush ? " workspace-view--flush" : ""}`}>{children}</div>
      </main>
    </div>
  );
}
