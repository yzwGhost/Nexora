import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError, KodoObjectValidationError } from "@/lib/kodo/client";
import { restoreDocumentVersion, VersionConflictError, VersionForbiddenError, VersionNotFoundError, VersionValidationError } from "@/lib/versions/service";

type Context = { params: Promise<{ documentId: string; versionId: string }> };

export async function POST(_: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { documentId, versionId } = await params;
  try {
    return NextResponse.json(await restoreDocumentVersion(user.id, documentId, versionId), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof VersionConflictError) return NextResponse.json({ error: error.message }, { status: 409 });
    const status = error instanceof VersionNotFoundError ? 404 : error instanceof VersionForbiddenError ? 403 : error instanceof VersionValidationError ? 400 : error instanceof KodoConfigurationError ? 503 : error instanceof KodoObjectValidationError ? 502 : 500;
    const message = status === 404 ? "历史版本不存在" : status === 403 ? "无权访问该文档" : status === 400 ? (error instanceof VersionValidationError ? error.message : "无法恢复该版本") : status === 503 ? "存储服务尚未配置" : status === 502 ? "存储对象暂时无法读取，请稍后重试" : "恢复版本失败";
    return NextResponse.json({ error: message }, { status });
  }
}
