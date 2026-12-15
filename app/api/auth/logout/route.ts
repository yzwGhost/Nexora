import { NextRequest, NextResponse } from "next/server";

import { SESSION_COOKIE_NAME } from "@/lib/auth/config";
import { clearSessionCookie, deleteSessionByToken } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    await deleteSessionByToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  } catch {
    // Clearing the browser cookie remains safe even when storage is unavailable.
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}
