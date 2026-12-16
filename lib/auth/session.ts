import "server-only";

import { createHmac, randomBytes } from "node:crypto";

import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { NextResponse } from "next/server";

import { createDatabase } from "@/lib/db/client";
import { invalidateOverviewCache } from "@/lib/overview/service";
import { sessions, users } from "@/lib/db/schema";
import { getSessionCookieOptions, readSessionSecret, SESSION_COOKIE_NAME, SESSION_DURATION_SECONDS } from "./config";

export type CurrentUser = Readonly<{ id: string; username: string }> ;

function hashSessionToken(token: string) {
  return createHmac("sha256", readSessionSecret()).update(token).digest("base64url");
}

export async function createSessionForUser(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_SECONDS * 1000);

  await createDatabase().insert(sessions).values({
    id: hashSessionToken(token),
    userId,
    expiresAt,
    createdAt: now,
  });
  invalidateOverviewCache(userId);

  return token;
}

export async function getUserForSessionToken(token: string): Promise<CurrentUser | null> {
  const database = createDatabase();
  const now = new Date();
  const sessionId = hashSessionToken(token);
  const [record] = await database
    .select({ id: users.id, username: users.username })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, now)))
    .limit(1);

  if (record) {
    return record;
  }

  await database.delete(sessions).where(eq(sessions.id, sessionId));
  return null;
}

export async function deleteSessionByToken(token: string | undefined) {
  if (!token) {
    return;
  }

  const database = createDatabase();
  const sessionId = hashSessionToken(token);
  const [record] = await database.select({ userId: sessions.userId }).from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  await database.delete(sessions).where(eq(sessions.id, sessionId));
  if (record) invalidateOverviewCache(record.userId);
}

export async function getCurrentUser() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return token ? getUserForSessionToken(token) : null;
}

export async function requireCurrentUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

export const requireCurrentUserCached = cache(async () => {
  return requireCurrentUser();
});

export async function requireRouteUser() {
  const user = await getCurrentUser();

  if (!user) {
    return null;
  }

  return user;
}

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE_NAME, "", { ...getSessionCookieOptions(), maxAge: 0 });
}
