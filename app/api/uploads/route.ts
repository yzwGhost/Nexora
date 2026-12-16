import { NextResponse } from "next/server";

import { requireRouteUser } from "@/lib/auth/session";
import { KodoConfigurationError } from "@/lib/kodo/client";
import { MetadataConflictError, MetadataNotFoundError } from "@/lib/metadata/service";
import { createUploadIntent, UploadValidationError } from "@/lib/uploads/service";

export async function POST(request: Request) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try {
    return NextResponse.json(await createUploadIntent(user.id, await request.json()), { status: 201 });
  } catch (error) {
    const status = error instanceof MetadataNotFoundError ? 404 : error instanceof MetadataConflictError ? 409 : error instanceof KodoConfigurationError ? 503 : error instanceof UploadValidationError ? 400 : 400;
    const message = status === 503 ? "存储服务尚未配置" : status === 409 ? "同一文件夹内名称必须唯一" : status === 404 ? "文件夹不存在" : "无法创建上传任务";
    return NextResponse.json({ error: message }, { status });
  }
}
