import "server-only";

import { count } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { ADMIN_USERNAME, AuthenticationConfigurationError } from "./config";
import { hashPassword } from "./password";

export async function initializeAdminIfNeeded() {
  const configuredUsername = process.env.INITIAL_ADMIN_USERNAME ?? ADMIN_USERNAME;
  const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
  const database = createDatabase();
  const [{ totalUsers }] = await database.select({ totalUsers: count() }).from(users);

  if (Number(totalUsers) > 0) {
    return;
  }

  if (configuredUsername !== ADMIN_USERNAME || !initialPassword) {
    throw new AuthenticationConfigurationError();
  }

  const now = new Date();
  await database
    .insert(users)
    .values({
      id: crypto.randomUUID(),
      username: ADMIN_USERNAME,
      passwordHash: await hashPassword(initialPassword),
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
}
