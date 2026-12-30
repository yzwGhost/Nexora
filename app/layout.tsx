import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./fonts";
import "./typography.css";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";

export const metadata: Metadata = {
  title: "Nexora",
  description: "个人数字工作空间",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/site.webmanifest",
};

const themeInitScript = `try { var t = localStorage.getItem("nexora-theme"); if (t === "light") { document.documentElement.classList.remove("dark"); } else { document.documentElement.classList.add("dark"); } } catch (e) {}`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html className="dark" lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
