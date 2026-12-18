import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";

import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { invalidateSessionCache, requireRouteUser } from "@/lib/auth/session";
import { createDatabase } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

const USERNAME_PATTERN = /^[A-Za-z0-9_\-\u4e00-\u9fa5]{2,32}$/;
const AVATAR_PATTERN = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_LENGTH = 400_000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

export async function PATCH(request: Request) {
  const currentUser = await requireRouteUser();
  if (!currentUser) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const updates: { updatedAt: Date; username?: string; avatarUrl?: string | null; passwordHash?: string } = {
    updatedAt: new Date(),
  };

  if ("username" in input) {
    const username = typeof input.username === "string" ? input.username.trim() : "";
    if (!USERNAME_PATTERN.test(username)) {
      return NextResponse.json({ error: "用户名需为 2-32 位中文、字母、数字、下划线或短横线" }, { status: 400 });
    }
    updates.username = username;
  }

  if ("avatarUrl" in input) {
    const avatarUrl = input.avatarUrl;
    if (avatarUrl !== null && (typeof avatarUrl !== "string" || avatarUrl.length > MAX_AVATAR_LENGTH || !AVATAR_PATTERN.test(avatarUrl))) {
      return NextResponse.json({ error: "头像格式不受支持或文件过大" }, { status: 400 });
    }
    updates.avatarUrl = avatarUrl;
  }

  if ("currentPassword" in input || "newPassword" in input) {
    const currentPassword = typeof input.currentPassword === "string" ? input.currentPassword : "";
    const newPassword = typeof input.newPassword === "string" ? input.newPassword : "";
    if (!currentPassword || newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      return NextResponse.json({ error: `新密码长度需为 ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} 位` }, { status: 400 });
    }
    const database = createDatabase();
    const [record] = await database.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, currentUser.id)).limit(1);
    if (!record || !(await verifyPassword(currentPassword, record.passwordHash))) {
      return NextResponse.json({ error: "当前密码不正确" }, { status: 400 });
    }
    updates.passwordHash = await hashPassword(newPassword);
  }

  if (Object.keys(updates).length === 1) {
    return NextResponse.json({ error: "没有可更新的内容" }, { status: 400 });
  }

  try {
    const database = createDatabase();
    if (updates.username) {
      const [conflict] = await database
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.username, updates.username), ne(users.id, currentUser.id)))
        .limit(1);
      if (conflict) {
        return NextResponse.json({ error: "该用户名已被使用" }, { status: 409 });
      }
    }
    await database.update(users).set(updates).where(eq(users.id, currentUser.id));
    invalidateSessionCache(currentUser.id);
    const [updated] = await database
      .select({ id: users.id, username: users.username, avatarUrl: users.avatarUrl })
      .from(users)
      .where(eq(users.id, currentUser.id))
      .limit(1);
    return NextResponse.json({ user: updated });
  } catch {
    return NextResponse.json({ error: "账户服务暂不可用" }, { status: 503 });
  }
}
