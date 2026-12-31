import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export const OAUTH_FLOW_PROVIDERS = [
  "linkedin",
  "instagram",
  "google",
  "whatsapp",
  "x",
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
  pkce?: boolean;
  /** Client credentials go in a Basic header instead of the form body. */
  basicAuth?: boolean;
}

export interface SignedOAuthStatePayload {
  state: string;
  provider: OAuthFlowProvider;
  brandId: string;
  sessionId: string;
  exp: number;
  codeVerifier?: string;
}

interface ProviderDefinition {
  label: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  clientIdEnv: string;
  clientSecretEnv: string;
  extraAuthParams?: Record<string, string>;
  pkce?: boolean;
  basicAuth?: boolean;
}

const PROVIDER_REGISTRY: Record<OAuthFlowProvider, ProviderDefinition> = {
  linkedin: {
    label: "LinkedIn OAuth",
    authorizeUrl: "https://www.linkedin.com/oauth/v2/authorization",
    tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
    scopes: ["openid", "profile", "w_member_social"],
    clientIdEnv: "LINKEDIN_CLIENT_ID",
    clientSecretEnv: "LINKEDIN_CLIENT_SECRET",
  },
  instagram: {
    label: "Instagram Graph",
    authorizeUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
    scopes: ["instagram_basic", "instagram_content_publish"],
    clientIdEnv: "META_APP_ID",
    clientSecretEnv: "META_APP_SECRET",
  },
  google: {
    label: "Google OAuth",
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scopes: ["openid", "email", "profile"],
    clientIdEnv: "GOOGLE_CLIENT_ID",
    clientSecretEnv: "GOOGLE_CLIENT_SECRET",
    extraAuthParams: {
      access_type: "offline",
      prompt: "consent",
    },
  },
  whatsapp: {
    label: "Meta OAuth (WhatsApp Business Platform resmi)",
    authorizeUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
    scopes: ["whatsapp_business_messaging", "whatsapp_business_management"],
    clientIdEnv: "META_APP_ID",
    clientSecretEnv: "META_APP_SECRET",
  },
  x: {
    label: "X (Twitter)",
    authorizeUrl: "https://x.com/i/oauth2/authorize",
    tokenUrl: "https://api.x.com/2/oauth2/token",
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
    clientIdEnv: "X_CLIENT_ID",
    clientSecretEnv: "X_CLIENT_SECRET",
    pkce: true,
    basicAuth: true,
  },
};

/**
 * Resolves OAuth 2.0 provider metadata and builds authorization URLs from a single registry table.
 */
export class OAuthProviderRegistry {
  public static isSupported(value: string): value is OAuthFlowProvider {
    return (OAUTH_FLOW_PROVIDERS as readonly string[]).includes(value);
  }

  public static getConfig(
    provider: OAuthFlowProvider,
    appUrl: string,
    env: NodeJS.ProcessEnv = process.env,
  ): OAuthProviderConfig {
    const def = PROVIDER_REGISTRY[provider];
    const baseUrl = appUrl.replace(/\/+$/, "");

    return {
      provider,
      label: def.label,
      authorizeUrl: def.authorizeUrl,
      tokenUrl: def.tokenUrl,
      scopes: def.scopes,
      clientId: env[def.clientIdEnv]?.trim() || null,
      clientSecret: env[def.clientSecretEnv]?.trim() || null,
      redirectUri: `${baseUrl}/api/publish/oauth/${provider}/callback`,
      extraAuthParams: def.extraAuthParams,
      pkce: def.pkce,
      basicAuth: def.basicAuth,
    };
  }

  public static buildAuthorizationUrl(
    config: OAuthProviderConfig,
    state: string,
    codeChallenge?: string,
  ): string {
    const url = new URL(config.authorizeUrl);
    if (codeChallenge) {
      url.searchParams.set("code_challenge", codeChallenge);
      url.searchParams.set("code_challenge_method", "S256");
    }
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
}

/**
 * Issues and verifies HMAC-SHA256 signed OAuth CSRF state cookies.
 */
export class SignedOAuthStateManager {
  public static create(params: {
    provider: OAuthFlowProvider;
    brandId: string;
    sessionId: string;
    signingSecret: string;
    ttlMs?: number;
    codeVerifier?: string;
  }): { state: string; cookieValue: string } {
    const state = randomBytes(24).toString("base64url");
    const payload: SignedOAuthStatePayload = {
      state,
      provider: params.provider,
      brandId: params.brandId,
      sessionId: params.sessionId,
      exp: Date.now() + (params.ttlMs ?? 10 * 60 * 1000),
      ...(params.codeVerifier ? { codeVerifier: params.codeVerifier } : {}),
    };
    const encodedPayload = Buffer.from(
      JSON.stringify(payload),
      "utf8",
    ).toString("base64url");
    const sig = createHmac("sha256", params.signingSecret)
      .update(encodedPayload)
      .digest("base64url");

    return {
      state,
      cookieValue: `${encodedPayload}.${sig}`,
    };
  }

  public static verify(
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
}

export function isOAuthFlowProvider(value: string): value is OAuthFlowProvider {
  return OAuthProviderRegistry.isSupported(value);
}

export function getOAuthProviderConfig(
  provider: OAuthFlowProvider,
  appUrl: string,
  env: NodeJS.ProcessEnv = process.env,
): OAuthProviderConfig {
  return OAuthProviderRegistry.getConfig(provider, appUrl, env);
}

export function buildAuthorizationUrl(
  config: OAuthProviderConfig,
  state: string,
  codeChallenge?: string,
): string {
  return OAuthProviderRegistry.buildAuthorizationUrl(
    config,
    state,
    codeChallenge,
  );
}

/** RFC 7636 S256 pair. The verifier stays in the signed, httpOnly state cookie. */
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function createSignedOAuthState(params: {
  provider: OAuthFlowProvider;
  brandId: string;
  sessionId: string;
  signingSecret: string;
  ttlMs?: number;
  codeVerifier?: string;
}): { state: string; cookieValue: string } {
  return SignedOAuthStateManager.create(params);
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
  return SignedOAuthStateManager.verify(cookieValue, params);
}
