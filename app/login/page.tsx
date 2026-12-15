import Image from "next/image";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { getCurrentUser } from "@/lib/auth/session";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  return (
    <main className="login-page">
      <section aria-labelledby="login-heading" className="login-card">
        <Image alt="Nexora" height={40} priority src="/brand/nexora-logo-dark.svg" unoptimized width={128} />
        <h1 id="login-heading">登录个人工作空间</h1>
        <p>使用管理员账号继续。</p>
        <LoginForm />
      </section>
    </main>
  );
}
