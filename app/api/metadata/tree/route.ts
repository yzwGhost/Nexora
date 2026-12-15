import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { getFolderTree } from "@/lib/metadata/service";

export async function GET() {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  return NextResponse.json({ folders: await getFolderTree(user.id) });
}
