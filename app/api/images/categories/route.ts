import { NextResponse } from "next/server";

import { requireRouteUser } from "@/lib/auth/session";
import { createImageCategory, ImageLibraryConflictError, ImageLibraryValidationError } from "@/lib/images/service";

export async function POST(request: Request) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try {
    const body = await request.json().catch(() => null) as { color?: unknown; name?: unknown } | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ImageLibraryValidationError("分类信息无效。");
    const category = await createImageCategory(user.id, body);
    return NextResponse.json({ category }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error instanceof ImageLibraryConflictError ? 409 : error instanceof ImageLibraryValidationError ? 400 : 500;
    const message = status === 409 ? "已有同名分类" : status === 400 ? (error as Error).message : "无法创建分类";
    return NextResponse.json({ error: message }, { status });
  }
}