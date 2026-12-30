import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { getTrashItems } from "@/lib/metadata/service";

export async function GET() {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try {
    return NextResponse.json(await getTrashItems(user.id), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "无法加载回收站" }, { status: 500 });
  }
}
