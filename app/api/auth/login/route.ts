import { NextResponse } from "next/server";

import { authenticateAndCreateSession } from "@/lib/auth/authenticate";
import { AuthenticationConfigurationError } from "@/lib/auth/config";
import { setSessionCookie } from "@/lib/auth/session";

const invalidCredentials = () => NextResponse.json({ error: "用户名或密码错误" }, { status: 401 });

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return invalidCredentials();
  }

  if (
    !body ||
    typeof body !== "object" ||
    typeof (body as { username?: unknown }).username !== "string" ||
    typeof (body as { password?: unknown }).password !== "string"
  ) {
    return invalidCredentials();
  }

  const { password, username } = body as { password: string; username: string };
  if (!username || !password || username.length > 128 || password.length > 1024) {
    return invalidCredentials();
  }

  try {
    const token = await authenticateAndCreateSession(username, password);
    if (!token) {
      return invalidCredentials();
    }

    const response = NextResponse.json({ ok: true });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    if (error instanceof AuthenticationConfigurationError) {
      return NextResponse.json({ error: "认证服务暂不可用" }, { status: 503 });
    }

    return NextResponse.json({ error: "认证服务暂不可用" }, { status: 503 });
  }
}
