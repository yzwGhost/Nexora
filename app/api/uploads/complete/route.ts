import { NextResponse } from "next/server";

import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError, KodoObjectValidationError } from "@/lib/kodo/client";
import { completeUploadIntent, UploadConflictError, UploadNotFoundError, UploadValidationError } from "@/lib/uploads/service";

export async function POST(request: Request) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try {
    return NextResponse.json({ document: await completeUploadIntent(user.id, await request.json()) }, { status: 201 });
  } catch (error) {
    const status = error instanceof UploadNotFoundError ? 404 : error instanceof UploadConflictError ? 409 : error instanceof UploadValidationError ? 400 : error instanceof KodoConfigurationError ? 503 : error instanceof KodoObjectValidationError ? 502 : 500;
    const message = error instanceof UploadValidationError ? error.message : status === 404 ? "上传已过期或不存在" : status === 409 ? "上传对象校验失败" : status === 503 ? "存储服务尚未配置" : status === 502 ? "存储对象暂时无法确认，请稍后重试" : "服务暂时不可用";
    return NextResponse.json({ error: message }, { status });
  }
}
