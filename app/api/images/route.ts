import { NextRequest, NextResponse } from "next/server";

import { requireRouteUser } from "@/lib/auth/session";
import { listImageLibrary } from "@/lib/images/service";
import { KodoConfigurationError } from "@/lib/kodo/client";

export async function GET(request: NextRequest) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const rawLimit = request.nextUrl.searchParams.get("limit");
  const parsedLimit = rawLimit === null ? undefined : Number.parseInt(rawLimit, 10);
  const limit = parsedLimit !== undefined && Number.isInteger(parsedLimit) && parsedLimit > 0 ? parsedLimit : undefined;
  try {
    return NextResponse.json(await listImageLibrary(user.id, limit), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error instanceof KodoConfigurationError ? 503 : 500;
    const message = status === 503 ? "存储服务尚未配置" : "无法加载图片库";
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
  }
}