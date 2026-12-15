import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { createDocument, MetadataConflictError, MetadataNotFoundError } from "@/lib/metadata/service";

export async function POST(request: Request) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try { const body = await request.json() as { name?: string; parentId?: string | null; kind?: "markdown" | "pdf" | "image"; mimeType?: string; sizeBytes?: number }; if (typeof body.name !== "string" || !body.kind) throw new MetadataConflictError(); return NextResponse.json({ document: await createDocument(user.id, body as Parameters<typeof createDocument>[1]) }, { status: 201 }); }
  catch (error) { return NextResponse.json({ error: error instanceof MetadataNotFoundError ? "文件夹不存在" : "无法创建文档" }, { status: error instanceof MetadataNotFoundError ? 404 : 409 }); }
}
