import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { executionTraces, oauthTokens } from "@/db/schema";
import { getCurrentSession, verifyBrandOwnershipInDb } from "@/lib/auth/session";
import { encryptToken } from "@/lib/crypto";
import { getServerEnv } from "@/lib/env";
import {
  getOAuthProviderConfig,
  isOAuthFlowProvider,
  OAUTH_STATE_COOKIE_NAME,
  verifySignedOAuthState,
} from "@/lib/oauth/providers";

interface TokenExchangeResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  const env = getServerEnv();
  const baseUrl = env.appUrl.replace(/\/+$/, "");
  const url = new URL(request.url);
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE_NAME);

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.redirect(new URL("/login?next=/settings", baseUrl));
  }

  if (!isOAuthFlowProvider(provider)) {
    return NextResponse.redirect(
      new URL(
        `/settings?oauth_error=unsupported_provider&provider=${encodeURIComponent(provider)}`,
        baseUrl,
      ),
    );
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return NextResponse.redirect(
      new URL(
        `/settings?oauth_error=provider_denied&provider=${encodeURIComponent(provider)}`,
        baseUrl,
      ),
    );
  }

  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  const verifiedState = verifySignedOAuthState(stateCookie, {
    returnedState,
    provider,
    sessionId: session.sessionId,
    signingSecret: env.oauthEncryptionKey,
  });

  if (!verifiedState.ok || !code) {
    return NextResponse.redirect(
      new URL(
        `/settings?oauth_error=invalid_state&provider=${encodeURIComponent(provider)}`,
        baseUrl,
      ),
    );
  }

  const brandId = verifiedState.payload.brandId;
  const hasAccess = await verifyBrandOwnershipInDb(session, brandId);
  if (!hasAccess) {
    return NextResponse.redirect(
      new URL("/settings?oauth_error=forbidden", baseUrl),
    );
  }

  const config = getOAuthProviderConfig(provider, env.appUrl);
  if (!config.clientId || !config.clientSecret) {
    return NextResponse.redirect(
      new URL(
        `/settings?oauth_error=not_configured&provider=${encodeURIComponent(provider)}`,
        baseUrl,
      ),
    );
  }

  const startedAt = Date.now();
  let tokenPayload: TokenExchangeResponse;
  try {
    const { codeVerifier } = verifiedState.payload;
    const tokenResponse = await fetch(config.tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        ...(config.basicAuth
          ? {
              Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`,
            }
          : {}),
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: config.redirectUri,
        client_id: config.clientId,
        ...(config.basicAuth ? {} : { client_secret: config.clientSecret }),
        ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!tokenResponse.ok) {
      return NextResponse.redirect(
        new URL(
          `/settings?oauth_error=token_exchange_failed&provider=${encodeURIComponent(provider)}`,
          baseUrl,
        ),
      );
    }

    tokenPayload = (await tokenResponse.json()) as TokenExchangeResponse;
  } catch {
    return NextResponse.redirect(
      new URL(
        `/settings?oauth_error=token_exchange_failed&provider=${encodeURIComponent(provider)}`,
        baseUrl,
      ),
    );
  }

  if (!tokenPayload.access_token) {
    return NextResponse.redirect(
      new URL(
        `/settings?oauth_error=missing_token&provider=${encodeURIComponent(provider)}`,
        baseUrl,
      ),
    );
  }

  const expiresInSec =
    typeof tokenPayload.expires_in === "number" && tokenPayload.expires_in > 0
      ? tokenPayload.expires_in
      : 60 * 60 * 24 * 30;
  const expiresAt = new Date(Date.now() + expiresInSec * 1000);
  const scopes = tokenPayload.scope
    ? tokenPayload.scope.split(/[\s,]+/).filter(Boolean)
    : config.scopes;

  await getDbTx().transaction(async (tx) => {
    const [inserted] = await tx
      .insert(oauthTokens)
      .values({
        brandId,
        provider,
        accountLabel: `${config.label} (Terhubung)`,
        encryptedAccessToken: encryptToken(tokenPayload.access_token!),
        encryptedRefreshToken: tokenPayload.refresh_token
          ? encryptToken(tokenPayload.refresh_token)
          : null,
        scopes,
        expiresAt,
      })
      .returning({ id: oauthTokens.id });

    await tx.insert(executionTraces).values({
      brandId,
      runId: `oauth-${randomBytes(4).toString("hex")}`,
      toolName: "oauth_callback_connect",
      inputJson: { provider, scopes },
      outputJson: { tokenId: inserted.id, encryptedAtRest: true },
      latencyMs: Date.now() - startedAt,
    });
  });

  return NextResponse.redirect(
    new URL(
      `/settings?oauth=connected&provider=${encodeURIComponent(provider)}`,
      baseUrl,
    ),
  );
}

