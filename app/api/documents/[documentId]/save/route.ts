import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError, KodoObjectValidationError } from "@/lib/kodo/client";
import { EditorConflictError, EditorForbiddenError, EditorNotFoundError, EditorValidationError, saveMarkdownDocument } from "@/lib/editor/service";

type Context = { params: Promise<{ documentId: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { documentId } = await params;
  const body = await request.json().catch(() => null) as { content?: unknown; expectedVersionNumber?: unknown } | null;
  if (!body) return NextResponse.json({ error: "保存内容无效" }, { status: 400 });
  try {
    return NextResponse.json(await saveMarkdownDocument(user.id, documentId, body), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof EditorConflictError) {
      return NextResponse.json({ error: "版本冲突，文档已被其他端修改，请选择重新加载或保留本地副本。", remote: error.remote }, { status: 409 });
    }
    const status = error instanceof EditorNotFoundError ? 404 : error instanceof EditorForbiddenError ? 403 : error instanceof EditorValidationError ? 400 : error instanceof KodoConfigurationError ? 503 : error instanceof KodoObjectValidationError ? 502 : 500;
    const message = status === 404 ? "文档不存在" : status === 403 ? "无权访问该文档" : status === 400 ? (error instanceof EditorValidationError ? error.message : "保存内容无效") : status === 503 ? "存储服务尚未配置" : status === 502 ? "无法写入存储服务，请稍后重试" : "保存失败，文档未被修改";
    return NextResponse.json({ error: message }, { status });
  }
}
