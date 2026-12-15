import "server-only";

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export class DatabaseConfigurationError extends Error {
  constructor() {
    super("Database configuration is incomplete. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env.local.");
    this.name = "DatabaseConfigurationError";
  }
}

export function isDatabaseConfigured() {
  return Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

function readDatabaseConfig() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new DatabaseConfigurationError();
  }

  return { authToken, url };
}

export function createDatabaseClient() {
  const { authToken, url } = readDatabaseConfig();
  return createClient({ authToken, url });
}

export function createDatabase() {
  return drizzle({ client: createDatabaseClient(), schema });
}
