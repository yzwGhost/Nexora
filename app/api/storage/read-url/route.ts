import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError } from "@/lib/kodo/client";
import { createDocumentReadUrl, StorageNotFoundError } from "@/lib/kodo/service";

export async function GET(request: NextRequest) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const documentId = request.nextUrl.searchParams.get("documentId");
  if (!documentId) return NextResponse.json({ error: "文档参数无效" }, { status: 400 });
  try { return NextResponse.json(await createDocumentReadUrl(user.id, documentId)); }
  catch (error) { const status = error instanceof StorageNotFoundError ? 404 : error instanceof KodoConfigurationError ? 503 : 400; return NextResponse.json({ error: status === 503 ? "存储服务尚未配置" : "无法生成私有读取链接" }, { status }); }
}
