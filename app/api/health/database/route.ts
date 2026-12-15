import { NextResponse } from "next/server";
import { createDatabaseClient, isDatabaseConfigured } from "@/lib/db/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { code: "database_not_configured", status: "unavailable" },
      { headers: { "Cache-Control": "no-store" }, status: 503 },
    );
  }

  try {
    await createDatabaseClient().execute("select 1 as health");
    return NextResponse.json(
      { status: "ok" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { code: "database_unavailable", status: "unavailable" },
      { headers: { "Cache-Control": "no-store" }, status: 503 },
    );
  }
}
