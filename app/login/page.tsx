import Image from "next/image";
import { redirect } from "next/navigation";

import GradientText from "@/components/GradientText";
import { GradientAsciiBackdrop } from "@/components/gradient-ascii-backdrop";
import { LoginForm } from "@/components/auth/login-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  return (
    <main className="relative isolate grid min-h-screen place-items-center overflow-hidden p-6">
      <GradientAsciiBackdrop className="login-backdrop" />
      <ThemeToggle />
      <Card className="relative w-full max-w-[400px] gap-0 border-border-default bg-surface p-8 shadow-none">
        <CardHeader className="gap-2 px-0">
          <span className="inline-flex">
            <Image alt="Nexora" className="hidden h-10 w-auto dark:block" height={40} priority src="/brand/nexora-logo-dark.svg" unoptimized width={128} />
            <Image alt="Nexora" className="block h-10 w-auto dark:hidden" height={40} src="/brand/nexora-logo-light.svg" unoptimized width={128} />
          </span>
          <h1 className="mt-5 text-[22px] font-semibold tracking-tight" id="login-heading">
            <GradientText colors={["var(--text-primary)", "var(--primary)", "var(--primary-hover)", "var(--text-primary)"]} animationSpeed={6}>
              登录个人工作空间
            </GradientText>
          </h1>
          <CardDescription>使用管理员账号继续。</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
