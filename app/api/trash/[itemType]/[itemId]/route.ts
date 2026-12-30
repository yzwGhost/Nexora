import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { MetadataConflictError, MetadataNotFoundError, permanentlyDeleteDocument, permanentlyDeleteFolder, restoreDocument, restoreFolder } from "@/lib/metadata/service";

type Context = { params: Promise<{ itemType: string; itemId: string }> };

function failure(error: unknown) {
  const status = error instanceof MetadataNotFoundError ? 404 : error instanceof MetadataConflictError ? 409 : 500;
  const message = status === 404 ? "回收站中不存在该条目" : status === 409 ? "目标位置已存在同名文件或文件夹" : "回收站操作失败";
  return NextResponse.json({ error: message }, { status });
}

export async function DELETE(_: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { itemType, itemId } = await params;
  if (itemType !== "folder" && itemType !== "document") return NextResponse.json({ error: "条目类型无效" }, { status: 400 });
  try {
    const item = itemType === "folder" ? await permanentlyDeleteFolder(user.id, itemId) : await permanentlyDeleteDocument(user.id, itemId);
    return NextResponse.json({ item, ok: true });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { itemType, itemId } = await params;
  if (itemType !== "folder" && itemType !== "document") return NextResponse.json({ error: "条目类型无效" }, { status: 400 });
  const body = await request.json().catch(() => null) as { action?: unknown } | null;
  if (body?.action !== "restore") return NextResponse.json({ error: "操作无效" }, { status: 400 });
  try {
    const item = itemType === "folder" ? await restoreFolder(user.id, itemId) : await restoreDocument(user.id, itemId);
    return NextResponse.json({ item, ok: true });
  } catch (error) {
    return failure(error);
  }
}
