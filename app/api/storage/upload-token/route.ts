import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError } from "@/lib/kodo/client";
import { createDocumentUploadCredential, StorageNotFoundError } from "@/lib/kodo/service";

export async function POST(request: Request) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try { const body = await request.json() as { documentId?: unknown }; if (typeof body.documentId !== "string") return NextResponse.json({ error: "文档参数无效" }, { status: 400 }); return NextResponse.json(await createDocumentUploadCredential(user.id, body.documentId)); }
  catch (error) { const status = error instanceof StorageNotFoundError ? 404 : error instanceof KodoConfigurationError ? 503 : 400; return NextResponse.json({ error: status === 503 ? "存储服务尚未配置" : "无法创建上传凭证" }, { status }); }
}
