import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const OAUTH_FLOW_PROVIDERS = [
  "linkedin",
  "instagram",
  "google",
  "whatsapp",
] as const;

export type OAuthFlowProvider = (typeof OAUTH_FLOW_PROVIDERS)[number];

export const OAUTH_STATE_COOKIE_NAME = "brandops_oauth_state";

export interface OAuthProviderConfig {
  provider: OAuthFlowProvider;
  label: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  clientId: string | null;
  clientSecret: string | null;
  redirectUri: string;
  extraAuthParams?: Record<string, string>;
}

export function isOAuthFlowProvider(value: string): value is OAuthFlowProvider {
  return (OAUTH_FLOW_PROVIDERS as readonly string[]).includes(value);
}

export function getOAuthProviderConfig(
  provider: OAuthFlowProvider,
  appUrl: string,
  env: NodeJS.ProcessEnv = process.env,
): OAuthProviderConfig {
  const baseUrl = appUrl.replace(/\/+$/, "");
  const redirectUri = `${baseUrl}/api/publish/oauth/${provider}/callback`;

  switch (provider) {
    case "linkedin":
      return {
        provider,
        label: "LinkedIn OAuth",
        authorizeUrl: "https://www.linkedin.com/oauth/v2/authorization",
        tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
        scopes: ["openid", "profile", "w_member_social"],
        clientId: env.LINKEDIN_CLIENT_ID?.trim() || null,
        clientSecret: env.LINKEDIN_CLIENT_SECRET?.trim() || null,
        redirectUri,
      };
    case "instagram":
      return {
        provider,
        label: "Instagram Graph",
        authorizeUrl: "https://www.facebook.com/v21.0/dialog/oauth",
        tokenUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
        scopes: ["instagram_basic", "instagram_content_publish"],
        clientId: env.META_APP_ID?.trim() || null,
        clientSecret: env.META_APP_SECRET?.trim() || null,
        redirectUri,
      };
    case "google":
      return {
        provider,
        label: "Google OAuth",
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        scopes: ["openid", "email", "profile"],
        clientId: env.GOOGLE_CLIENT_ID?.trim() || null,
        clientSecret: env.GOOGLE_CLIENT_SECRET?.trim() || null,
        redirectUri,
        extraAuthParams: {
          access_type: "offline",
          prompt: "consent",
        },
      };
    case "whatsapp":
      return {
        provider,
        label: "Meta OAuth (WhatsApp Business Platform resmi)",
        authorizeUrl: "https://www.facebook.com/v21.0/dialog/oauth",
        tokenUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
        scopes: ["whatsapp_business_messaging", "whatsapp_business_management"],
        clientId: env.META_APP_ID?.trim() || null,
        clientSecret: env.META_APP_SECRET?.trim() || null,
        redirectUri,
      };
  }
}

export function buildAuthorizationUrl(
  config: OAuthProviderConfig,
  state: string,
): string {
  const url = new URL(config.authorizeUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId ?? "");
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("scope", config.scopes.join(" "));
  url.searchParams.set("state", state);

  if (config.extraAuthParams) {
    for (const [key, value] of Object.entries(config.extraAuthParams)) {
      url.searchParams.set(key, value);
    }
  }

  return url.toString();
}

export interface SignedOAuthStatePayload {
  state: string;
  provider: OAuthFlowProvider;
  brandId: string;
  sessionId: string;
  exp: number;
}

export function createSignedOAuthState(
  params: {
    provider: OAuthFlowProvider;
    brandId: string;
    sessionId: string;
    signingSecret: string;
    ttlMs?: number;
  },
): { state: string; cookieValue: string } {
  const state = randomBytes(24).toString("base64url");
  const payload: SignedOAuthStatePayload = {
    state,
    provider: params.provider,
    brandId: params.brandId,
    sessionId: params.sessionId,
    exp: Date.now() + (params.ttlMs ?? 10 * 60 * 1000),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", params.signingSecret)
    .update(encodedPayload)
    .digest("base64url");

  return {
    state,
    cookieValue: `${encodedPayload}.${sig}`,
  };
}

export function verifySignedOAuthState(
  cookieValue: string | undefined,
  params: {
    returnedState: string | null;
    provider: OAuthFlowProvider;
    sessionId: string;
    signingSecret: string;
    nowMs?: number;
  },
): { ok: true; payload: SignedOAuthStatePayload } | { ok: false; reason: string } {
  if (!cookieValue || !params.returnedState) {
    return { ok: false, reason: "Parameter state OAuth tidak ditemukan." };
  }

  const parts = cookieValue.split(".");
  if (parts.length !== 2) {
    return { ok: false, reason: "Format cookie state OAuth tidak valid." };
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = createHmac("sha256", params.signingSecret)
    .update(encodedPayload)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { ok: false, reason: "Signature state OAuth tidak cocok." };
  }

  let parsed: SignedOAuthStatePayload;
  try {
    parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as SignedOAuthStatePayload;
  } catch {
    return { ok: false, reason: "Payload state OAuth tidak dapat dibaca." };
  }

  const nowMs = params.nowMs ?? Date.now();
  if (parsed.exp < nowMs) {
    return { ok: false, reason: "Sesi state OAuth sudah kedaluwarsa." };
  }

  if (parsed.provider !== params.provider) {
    return { ok: false, reason: "Provider OAuth tidak sesuai." };
  }

  if (parsed.sessionId !== params.sessionId) {
    return { ok: false, reason: "Sesi pengguna tidak cocok dengan state." };
  }

  const stateA = Buffer.from(parsed.state, "utf8");
  const stateB = Buffer.from(params.returnedState, "utf8");
  if (stateA.length !== stateB.length || !timingSafeEqual(stateA, stateB)) {
    return { ok: false, reason: "Nilai state CSRF tidak cocok." };
  }

  return { ok: true, payload: parsed };
}

