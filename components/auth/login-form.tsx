"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", {
      body: JSON.stringify({
        password: formData.get("password"),
        username: formData.get("username"),
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;

    setIsSubmitting(false);
    if (!response.ok) {
      setError(payload?.error ?? "认证服务暂不可用");
      return;
    }

    router.replace("/");
    router.refresh();
  }

  return (
    <form className="mt-7 grid gap-3" onSubmit={handleSubmit}>
      <div className="grid gap-2">
        <Label htmlFor="username">用户名</Label>
        <Input autoComplete="username" className="h-10 bg-background px-2.5" id="username" name="username" required type="text" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">密码</Label>
        <Input autoComplete="current-password" className="h-10 bg-background px-2.5" id="password" name="password" required type="password" />
      </div>
      {error ? (
        <Alert className="login-error" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button className="mt-3 h-10 justify-self-start px-4 font-semibold" disabled={isSubmitting} type="submit">
        {isSubmitting ? "正在登录…" : "登录"}
      </Button>
    </form>
  );
}
