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

type SharedClient = ReturnType<typeof createClient>;

let sharedClient: SharedClient | null = null;
let sharedConfigKey = "";

function getSharedClient() {
  const config = readDatabaseConfig();
  const key = `${config.url}\n${config.authToken}`;
  if (!sharedClient || sharedConfigKey !== key) {
    sharedClient = createClient({ authToken: config.authToken, url: config.url });
    sharedConfigKey = key;
  }
  return sharedClient;
}

export function createDatabaseClient() {
  return getSharedClient();
}

export function createDatabase() {
  return drizzle({ client: getSharedClient(), schema });
}
