import Image from "next/image";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <Card className="w-full max-w-[400px] gap-0 border-border-default bg-surface p-8 shadow-none">
        <CardHeader className="gap-2 px-0">
          <Image alt="Nexora" height={40} priority src="/brand/nexora-logo-dark.svg" unoptimized width={128} />
          <h1 className="mt-5 text-[22px] font-semibold tracking-tight" id="login-heading">
            登录个人工作空间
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
