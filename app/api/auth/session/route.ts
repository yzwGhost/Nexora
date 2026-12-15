import { NextResponse } from "next/server";

import { requireRouteUser } from "@/lib/auth/session";

export async function GET() {
  const user = await requireRouteUser();

  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  return NextResponse.json({ user });
}
