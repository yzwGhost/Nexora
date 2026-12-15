import "server-only";

import { eq } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { initializeAdminIfNeeded } from "./bootstrap";
import { ADMIN_USERNAME } from "./config";
import { verifyPassword } from "./password";
import { createSessionForUser } from "./session";

const DUMMY_PASSWORD_HASH = "$2b$12$vlVlCxwwkkwoTVHvZVK5XeTEGIsLqo.X1oPbzCjV41zT5BIyd2cW2";

export async function authenticateAndCreateSession(username: string, password: string) {
  await initializeAdminIfNeeded();

  const [user] = await createDatabase()
    .select({ id: users.id, username: users.username, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);
  const passwordMatches = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);

  if (!user || user.username !== ADMIN_USERNAME || !passwordMatches) {
    return null;
  }

  return createSessionForUser(user.id);
}
