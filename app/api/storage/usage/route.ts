import { NextResponse } from "next/server";

import { requireRouteUser } from "@/lib/auth/session";
import { getStorageUsage } from "@/lib/usage/service";

export async function GET() {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  try {
    const usage = await getStorageUsage(user.id);
    return NextResponse.json(usage, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to read storage usage.", error);
    return NextResponse.json({ error: "存储用量暂不可用" }, { status: 503 });
  }
}
