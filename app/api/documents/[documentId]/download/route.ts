import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError, KodoObjectValidationError } from "@/lib/kodo/client";
import { createDocumentDownload, StorageForbiddenError, StorageNotFoundError } from "@/lib/kodo/service";

type Context = { params: Promise<{ documentId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { documentId } = await params;
  const versionId = request.nextUrl.searchParams.get("versionId") ?? undefined;
  try {
    const { body, contentLength, document } = await createDocumentDownload(user.id, documentId, versionId);
    const encodedName = encodeURIComponent(document.name);
    const headers: Record<string, string> = {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodedName}`,
      "Content-Type": document.mimeType,
    };
    if (contentLength) headers["Content-Length"] = contentLength;
    return new Response(body, { headers, status: 200 });
  } catch (error) {
    const status = error instanceof StorageNotFoundError ? 404 : error instanceof StorageForbiddenError ? 403 : error instanceof KodoConfigurationError ? 503 : error instanceof KodoObjectValidationError ? 502 : 500;
    const message = status === 404 ? "文档不存在" : status === 403 ? "无权访问该文档" : status === 503 ? "存储服务尚未配置" : status === 502 ? "存储对象暂时无法读取，请稍后重试" : "无法下载文件";
    return NextResponse.json({ error: message }, { status });
  }
}
