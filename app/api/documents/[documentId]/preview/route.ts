import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError, KodoObjectValidationError } from "@/lib/kodo/client";
import { getDocumentPreview, StorageForbiddenError, StorageNotFoundError } from "@/lib/kodo/service";

type Context = { params: Promise<{ documentId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { documentId } = await params;
  const versionId = request.nextUrl.searchParams.get("versionId") ?? undefined;
  try {
    return NextResponse.json(await getDocumentPreview(user.id, documentId, versionId), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error instanceof StorageNotFoundError ? 404 : error instanceof StorageForbiddenError ? 403 : error instanceof KodoConfigurationError ? 503 : error instanceof KodoObjectValidationError ? 502 : 500;
    const message = status === 404 ? "文档不存在" : status === 403 ? "无权访问该文档" : status === 503 ? "存储服务尚未配置" : status === 502 ? "存储对象暂时无法读取，请稍后重试" : "无法加载预览";
    return NextResponse.json({ error: message }, { status });
  }
}
