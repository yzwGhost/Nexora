import { NextResponse } from "next/server";

import { requireRouteUser } from "@/lib/auth/session";
import { getGameState, MiningConflictError, MiningValidationError, startMining } from "@/lib/game/service";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET() {
  const user = await requireRouteUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { headers: NO_STORE_HEADERS, status: 401 });
  }

  try {
    const state = await getGameState(user.id);
    return NextResponse.json({ state }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ error: "采矿服务暂不可用" }, { headers: NO_STORE_HEADERS, status: 503 });
  }
}

export async function POST(request: Request) {
  const user = await requireRouteUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { headers: NO_STORE_HEADERS, status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { headers: NO_STORE_HEADERS, status: 400 });
  }

  const durationSeconds =
    body && typeof body === "object" ? (body as { durationSeconds?: unknown }).durationSeconds : undefined;

  try {
    const state = await startMining(user.id, durationSeconds);
    return NextResponse.json({ state }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof MiningValidationError) {
      return NextResponse.json({ error: error.message }, { headers: NO_STORE_HEADERS, status: 400 });
    }
    if (error instanceof MiningConflictError) {
      return NextResponse.json({ error: error.message }, { headers: NO_STORE_HEADERS, status: 409 });
    }
    return NextResponse.json({ error: "采矿服务暂不可用" }, { headers: NO_STORE_HEADERS, status: 503 });
  }
}
