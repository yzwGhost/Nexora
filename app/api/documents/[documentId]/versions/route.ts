import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { listDocumentVersions, VersionForbiddenError, VersionNotFoundError } from "@/lib/versions/service";

type Context = { params: Promise<{ documentId: string }> };

export async function GET(_: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { documentId } = await params;
  try {
    return NextResponse.json(await listDocumentVersions(user.id, documentId), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error instanceof VersionNotFoundError ? 404 : error instanceof VersionForbiddenError ? 403 : 500;
    return NextResponse.json({ error: status === 404 ? "文档不存在" : status === 403 ? "无权访问该文档" : "无法加载版本历史" }, { status });
  }
}
