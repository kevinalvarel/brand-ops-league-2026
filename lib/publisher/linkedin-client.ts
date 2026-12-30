import "server-only";

export interface LinkedInPublishResult {
  ok: boolean;
  externalPostId?: string;
  errorMessage?: string;
}

/**
 * Publishes posts to LinkedIn v2 UGC API using an active OAuth access token.
 */
export class LinkedInChannelPublisher {
  public async publish(params: {
    accessToken: string;
    caption: string;
    attributionUrl?: string | null;
  }): Promise<LinkedInPublishResult> {
    try {
      const profileRes = await fetch("https://api.linkedin.com/v2/userinfo", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
        },
        signal: AbortSignal.timeout(10_000),
      });

      if (!profileRes.ok) {
        return {
          ok: false,
          errorMessage: `Gagal membaca profil LinkedIn (HTTP ${profileRes.status}). Token mungkin kedaluwarsa.`,
        };
      }

      const profile = (await profileRes.json()) as { sub?: string };
      if (!profile.sub) {
        return {
          ok: false,
          errorMessage:
            "ID pengguna LinkedIn (sub) tidak tersedia pada token ini.",
        };
      }

      const textWithLink = params.attributionUrl
        ? `${params.caption}\n\nInfo lengkap: ${params.attributionUrl}`
        : params.caption;

      const ugcRes = await fetch("https://api.linkedin.com/v2/ugcPosts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
          "X-Restli-Protocol-Version": "2.0.0",
        },
        body: JSON.stringify({
          author: `urn:li:person:${profile.sub}`,
          lifecycleState: "PUBLISHED",
          specificContent: {
            "com.linkedin.ugc.ShareContent": {
              shareCommentary: {
                text: textWithLink,
              },
              shareMediaCategory: "NONE",
            },
          },
          visibility: {
            "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!ugcRes.ok) {
        return {
          ok: false,
          errorMessage: `LinkedIn menolak publikasi (HTTP ${ugcRes.status}).`,
        };
      }

      const restliId = ugcRes.headers.get("x-restli-id");
      const json = (await ugcRes.json().catch(() => null)) as {
        id?: string;
      } | null;

      return {
        ok: true,
        externalPostId: restliId ?? json?.id ?? "linkedin-published",
      };
    } catch (error) {
      return {
        ok: false,
        errorMessage:
          error instanceof Error
            ? `Koneksi ke LinkedIn gagal: ${error.message}`
            : "Koneksi ke API LinkedIn terputus.",
      };
    }
  }
}

export const defaultLinkedInPublisher = new LinkedInChannelPublisher();

export async function publishToLinkedIn(params: {
  accessToken: string;
  caption: string;
  attributionUrl?: string | null;
}): Promise<LinkedInPublishResult> {
  return defaultLinkedInPublisher.publish(params);
}
