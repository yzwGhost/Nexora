import "server-only";

export const ADMIN_USERNAME = "ghost666";
export const SESSION_COOKIE_NAME = "nexora_session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30;

export class AuthenticationConfigurationError extends Error {
  constructor() {
    super("Authentication configuration is incomplete.");
    this.name = "AuthenticationConfigurationError";
  }
}

export function readSessionSecret() {
  const secret = process.env.NEXTAUTH_SECRET;

  if (!secret) {
    throw new AuthenticationConfigurationError();
  }

  return secret;
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    maxAge: SESSION_DURATION_SECONDS,
    path: "/",
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
}
