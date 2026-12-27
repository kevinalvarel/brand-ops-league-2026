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
    upstashRedisRestUrl: process.env.UPSTASH_REDIS_REST_URL?.trim() || null,
    upstashRedisRestToken: process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || null,
    linkedinClientId: process.env.LINKEDIN_CLIENT_ID?.trim() || null,
    linkedinClientSecret: process.env.LINKEDIN_CLIENT_SECRET?.trim() || null,
    metaAppId: process.env.META_APP_ID?.trim() || null,
    metaAppSecret: process.env.META_APP_SECRET?.trim() || null,
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || null,
    whatsappWebhookVerifyToken:
      process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || null,
    emailWebhookSecret: process.env.EMAIL_WEBHOOK_SECRET?.trim() || null,
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || null,
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    geminiImageModel:
      process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3.1-flash-image",
    scraperServiceUrl: process.env.SCRAPER_SERVICE_URL?.trim() || null,
    scraperInternalSecret: process.env.SCRAPER_INTERNAL_SECRET?.trim() || null,
  };
}
