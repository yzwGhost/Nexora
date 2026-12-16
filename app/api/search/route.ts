import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/auth/session";
import { searchWorkspace, SearchValidationError } from "@/lib/search/service";

export async function GET(request: NextRequest) {
  const user = await requireRouteUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const query = request.nextUrl.searchParams.get("q") ?? "";
  try {
    return NextResponse.json(await searchWorkspace(user.id, query), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error instanceof SearchValidationError ? 400 : 500;
    return NextResponse.json({ error: status === 400 ? (error instanceof SearchValidationError ? error.message : "搜索参数无效") : "搜索失败" }, { status });
  }
}
