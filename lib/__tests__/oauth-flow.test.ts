import { describe, expect, it } from "vitest";

import {
  buildAuthorizationUrl,
  createSignedOAuthState,
  getOAuthProviderConfig,
  isOAuthFlowProvider,
  verifySignedOAuthState,
} from "../oauth/providers";

describe("OAuth 2.0 provider config & anti-CSRF state", () => {
  it("builds authorization URLs for supported providers", () => {
    expect(isOAuthFlowProvider("linkedin")).toBe(true);
    expect(isOAuthFlowProvider("instagram")).toBe(true);
    expect(isOAuthFlowProvider("google")).toBe(true);
    expect(isOAuthFlowProvider("whatsapp")).toBe(true);
    expect(isOAuthFlowProvider("unknown")).toBe(false);

    const config = getOAuthProviderConfig(
      "linkedin",
      "https://brandops.example.com/",
      {
        NODE_ENV: "test",
        LINKEDIN_CLIENT_ID: "li-client-123",
        LINKEDIN_CLIENT_SECRET: "li-secret",
      },
    );

    const authUrl = new URL(buildAuthorizationUrl(config, "state-abc"));
    expect(authUrl.origin).toBe("https://www.linkedin.com");
    expect(authUrl.searchParams.get("client_id")).toBe("li-client-123");
    expect(authUrl.searchParams.get("redirect_uri")).toBe(
      "https://brandops.example.com/api/publish/oauth/linkedin/callback",
    );
    expect(authUrl.searchParams.get("state")).toBe("state-abc");
  });

  it("signs and verifies anti-CSRF OAuth state cookies", () => {
    const signingSecret = "a".repeat(64);
    const { state, cookieValue } = createSignedOAuthState({
      provider: "linkedin",
      brandId: "550e8400-e29b-41d4-a716-446655440000",
      sessionId: "sess-123",
      signingSecret,
    });

    const valid = verifySignedOAuthState(cookieValue, {
      returnedState: state,
      provider: "linkedin",
      sessionId: "sess-123",
      signingSecret,
    });
    expect(valid.ok).toBe(true);

    const wrongProvider = verifySignedOAuthState(cookieValue, {
      returnedState: state,
      provider: "google",
      sessionId: "sess-123",
      signingSecret,
    });
    expect(wrongProvider.ok).toBe(false);

    const wrongState = verifySignedOAuthState(cookieValue, {
      returnedState: "tampered",
      provider: "linkedin",
      sessionId: "sess-123",
      signingSecret,
    });
    expect(wrongState.ok).toBe(false);
  });
});

