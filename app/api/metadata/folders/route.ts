import { NextRequest, NextResponse } from "next/server";
import { createFolder, getFolderContents, getFolderTree, MetadataConflictError, MetadataNotFoundError } from "@/lib/metadata/service";
import { requireRouteUser } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const folderId = request.nextUrl.searchParams.get("folderId");
  if (folderId || request.nextUrl.searchParams.get("contents") === "1") return NextResponse.json(await getFolderContents(user.id, folderId));
  return NextResponse.json({ folders: await getFolderTree(user.id) });
}

export async function POST(request: Request) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try { const body = await request.json() as { name?: string; parentId?: string | null }; if (typeof body.name !== "string") throw new MetadataConflictError(); return NextResponse.json({ folder: await createFolder(user.id, { name: body.name, parentId: body.parentId }) }, { status: 201 }); }
  catch (error) { return NextResponse.json({ error: error instanceof MetadataNotFoundError ? "父文件夹不存在" : "无法创建文件夹" }, { status: error instanceof MetadataNotFoundError ? 404 : 409 }); }
}
