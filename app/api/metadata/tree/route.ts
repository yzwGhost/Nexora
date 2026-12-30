import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { getFileTree } from "@/lib/metadata/service";

export async function GET() {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  return NextResponse.json(await getFileTree(user.id));
}
