import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { InvalidFolderMoveError, MetadataConflictError, MetadataNotFoundError, moveFolder, renameFolder, softDeleteFolder } from "@/lib/metadata/service";

type Context = { params: Promise<{ folderId: string }> };
const failure = (error: unknown) => NextResponse.json({ error: error instanceof InvalidFolderMoveError ? "无效的文件夹移动" : error instanceof MetadataNotFoundError ? "文件夹不存在" : "操作无法完成" }, { status: error instanceof MetadataNotFoundError ? 404 : error instanceof MetadataConflictError || error instanceof InvalidFolderMoveError ? 409 : 400 });

export async function PATCH(request: NextRequest, { params }: Context) {
  const user = await requireRouteUser(); if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { folderId } = await params;
  try { const body = await request.json() as { name?: unknown; parentId?: unknown }; if (typeof body.name === "string") await renameFolder(user.id, folderId, body.name); else if (body.parentId === null || typeof body.parentId === "string") await moveFolder(user.id, folderId, body.parentId); else throw new MetadataConflictError(); return NextResponse.json({ ok: true }); } catch (error) { return failure(error); }
}

export async function DELETE(_: NextRequest, { params }: Context) {
  const user = await requireRouteUser(); if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try { await softDeleteFolder(user.id, (await params).folderId); return NextResponse.json({ ok: true }); } catch (error) { return failure(error); }
}
