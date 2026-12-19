import { NextRequest, NextResponse } from "next/server";

import { requireRouteUser } from "@/lib/auth/session";
import { ImageLibraryNotFoundError, ImageLibraryValidationError, updateImage } from "@/lib/images/service";

type Context = { params: Promise<{ imageId: string }> };

export async function PATCH(request: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { imageId } = await params;
  try {
    const body = await request.json().catch(() => null) as { categoryId?: unknown; favorite?: unknown; note?: unknown } | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ImageLibraryValidationError("图片更新参数无效。");
    const image = await updateImage(user.id, imageId, body);
    return NextResponse.json({ image }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error instanceof ImageLibraryNotFoundError ? 404 : error instanceof ImageLibraryValidationError ? 400 : 500;
    const message = status === 404 ? "图片不存在" : status === 400 ? (error as Error).message : "无法更新图片";
    return NextResponse.json({ error: message }, { status });
  }
}