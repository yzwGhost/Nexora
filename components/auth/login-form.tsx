"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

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
    <form className="login-form" onSubmit={handleSubmit}>
      <label htmlFor="username">用户名</label>
      <input autoComplete="username" id="username" name="username" required type="text" />
      <label htmlFor="password">密码</label>
      <input autoComplete="current-password" id="password" name="password" required type="password" />
      {error ? <p className="login-error" role="alert">{error}</p> : null}
      <button className="button primary" disabled={isSubmitting} type="submit">
        {isSubmitting ? "正在登录…" : "登录"}
      </button>
    </form>
  );
}
