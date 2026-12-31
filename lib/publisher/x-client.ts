const TOKEN_URL = "https://api.x.com/2/oauth2/token";
const LINK_LENGTH = 23;

export interface XPublishResult {
  ok: boolean;
  externalPostId?: string;
  errorMessage?: string;
}

/** Length as X counts it for Latin text: any link costs 23 characters. */
export function xPostLength(caption: string, hasLink: boolean): number {
  return caption.length + (hasLink ? LINK_LENGTH + 2 : 0);
}

export async function publishToX(params: {
  accessToken: string;
  caption: string;
  attributionUrl?: string | null;
}): Promise<XPublishResult> {
  const length = xPostLength(params.caption, Boolean(params.attributionUrl));
  if (length > 280) {
    return {
      ok: false,
      errorMessage: `Terlalu panjang untuk X: ${length} dari 280 karakter (termasuk tautan).`,
    };
  }

  try {
    const response = await fetch("https://api.x.com/2/tweets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: params.attributionUrl
          ? `${params.caption}\n\n${params.attributionUrl}`
          : params.caption,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json().catch(() => null)) as {
      data?: { id?: string };
      detail?: string;
    } | null;
    if (!response.ok || !data?.data?.id) {
      return {
        ok: false,
        errorMessage: `X menolak publikasi (HTTP ${response.status})${data?.detail ? `: ${data.detail.slice(0, 160)}` : ""}.`,
      };
    }
    return { ok: true, externalPostId: data.data.id };
  } catch {
    return { ok: false, errorMessage: "Koneksi ke X gagal. Coba ulang." };
  }
}

/** X access tokens last two hours, and each refresh returns a new refresh token. */
export async function refreshXToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string | null;
}): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date;
} | null> {
  try {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        ...(params.clientSecret
          ? {
              Authorization: `Basic ${Buffer.from(`${params.clientId}:${params.clientSecret}`).toString("base64")}`,
            }
          : {}),
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: params.refreshToken,
        client_id: params.clientId,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json().catch(() => null)) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    } | null;
    if (!response.ok || !data?.access_token) return null;
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? null,
      expiresAt: new Date(Date.now() + (data.expires_in ?? 7200) * 1000),
    };
  } catch {
    return null;
  }
}
