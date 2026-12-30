import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { MetadataConflictError, MetadataNotFoundError, moveDocument, renameDocument, softDeleteDocument } from "@/lib/metadata/service";

type Context = { params: Promise<{ documentId: string }> };
const failure = (error: unknown) => NextResponse.json({ error: error instanceof MetadataNotFoundError ? "文档不存在" : "操作无法完成" }, { status: error instanceof MetadataNotFoundError ? 404 : error instanceof MetadataConflictError ? 409 : 400 });

export async function PATCH(request: NextRequest, { params }: Context) {
  const user = await requireRouteUser(); if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { documentId } = await params;
  try { const body = await request.json() as { name?: unknown; folderId?: unknown }; if (typeof body.name === "string") await renameDocument(user.id, documentId, body.name); else if (body.folderId === null || typeof body.folderId === "string") await moveDocument(user.id, documentId, body.folderId); else throw new MetadataConflictError(); return NextResponse.json({ ok: true }); } catch (error) { return failure(error); }
}

export async function DELETE(_: NextRequest, { params }: Context) {
  const user = await requireRouteUser(); if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try { await softDeleteDocument(user.id, (await params).documentId); return NextResponse.json({ ok: true }); } catch (error) { return failure(error); }
}
