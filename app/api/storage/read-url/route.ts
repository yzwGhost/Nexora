import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError, KodoObjectValidationError } from "@/lib/kodo/client";
import { createDocumentReadUrl, StorageForbiddenError, StorageNotFoundError } from "@/lib/kodo/service";

export async function GET(request: NextRequest) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const documentId = request.nextUrl.searchParams.get("documentId");
  if (!documentId) return NextResponse.json({ error: "文档参数无效" }, { status: 400 });
  const versionId = request.nextUrl.searchParams.get("versionId") ?? undefined;
  try { return NextResponse.json(await createDocumentReadUrl(user.id, documentId, versionId), { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { const status = error instanceof StorageNotFoundError ? 404 : error instanceof StorageForbiddenError ? 403 : error instanceof KodoConfigurationError ? 503 : error instanceof KodoObjectValidationError ? 502 : 400; const message = status === 403 ? "无权访问该文档" : status === 503 ? "存储服务尚未配置" : status === 502 ? "存储对象暂时无法读取，请稍后重试" : "无法生成私有读取链接"; return NextResponse.json({ error: message }, { status }); }
}
