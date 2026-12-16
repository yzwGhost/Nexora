import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError, KodoObjectValidationError } from "@/lib/kodo/client";
import { EditorForbiddenError, EditorNotFoundError, EditorValidationError, getEditorState } from "@/lib/editor/service";

type Context = { params: Promise<{ documentId: string }> };

export async function GET(_: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { documentId } = await params;
  try {
    return NextResponse.json(await getEditorState(user.id, documentId), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error instanceof EditorNotFoundError ? 404 : error instanceof EditorForbiddenError ? 403 : error instanceof EditorValidationError ? 400 : error instanceof KodoConfigurationError ? 503 : error instanceof KodoObjectValidationError ? 502 : 500;
    const message = status === 404 ? "文档不存在" : status === 403 ? "无权访问该文档" : status === 400 ? (error instanceof EditorValidationError ? error.message : "无法打开文档") : status === 503 ? "存储服务尚未配置" : status === 502 ? "存储对象暂时无法读取，请稍后重试" : "无法加载文档";
    return NextResponse.json({ error: message }, { status });
  }
}
