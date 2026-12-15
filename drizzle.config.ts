import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Prefer each computer's private .env.local, then support the existing local .env fallback.
config({ path: ".env.local" });
config();

export default defineConfig({
  dialect: "turso",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL ?? "file:./.data/nexora.db",
    // drizzle-kit requires a value for the Turso dialect even when the local file fallback ignores it.
    authToken: process.env.TURSO_AUTH_TOKEN ?? "local-development-only",
  },
  strict: true,
  verbose: true,
});
