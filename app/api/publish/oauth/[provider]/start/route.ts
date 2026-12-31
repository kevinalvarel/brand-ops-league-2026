import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getServerEnv } from "@/lib/env";
import {
  buildAuthorizationUrl,
  createPkcePair,
  createSignedOAuthState,
  getOAuthProviderConfig,
  isOAuthFlowProvider,
  OAUTH_STATE_COOKIE_NAME,
} from "@/lib/oauth/providers";

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  const env = getServerEnv();
  const baseUrl = env.appUrl.replace(/\/+$/, "");

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.redirect(
      new URL(`/login?next=${encodeURIComponent("/settings")}`, baseUrl),
    );
  }

  if (!isOAuthFlowProvider(provider)) {
    return NextResponse.redirect(
      new URL(
        `/settings?oauth_error=unsupported_provider&provider=${encodeURIComponent(provider)}`,
        baseUrl,
      ),
    );
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.redirect(new URL("/onboarding", baseUrl));
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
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

  const pkce = config.pkce ? createPkcePair() : null;
  const { state, cookieValue } = createSignedOAuthState({
    provider,
    brandId: activeBrand.id,
    sessionId: session.sessionId,
    signingSecret: env.oauthEncryptionKey,
    codeVerifier: pkce?.verifier,
  });

  const cookieStore = await cookies();
  cookieStore.set(OAUTH_STATE_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: env.isProduction,
    maxAge: 600,
  });

  const authorizeUrl = buildAuthorizationUrl(config, state, pkce?.challenge);
  return NextResponse.redirect(authorizeUrl);
}

