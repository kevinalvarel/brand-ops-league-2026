import "server-only";

export function getServerEnv() {
  const databaseUrl = process.env.DATABASE_URL;
  const oauthEncryptionKey = process.env.OAUTH_ENCRYPTION_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required.");
  }

  if (!oauthEncryptionKey) {
    throw new Error("OAUTH_ENCRYPTION_KEY is required.");
  }

  return {
    databaseUrl,
    directUrl: process.env.DIRECT_URL ?? databaseUrl,
    oauthEncryptionKey,
    appUrl,
    isProduction: process.env.NODE_ENV === "production",
  };
}

