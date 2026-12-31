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
  /** Registers and uploads one image, returning its asset URN. */
  private async uploadImage(
    accessToken: string,
    owner: string,
    base64: string,
  ): Promise<string | null> {
    const register = await fetch(
      "https://api.linkedin.com/v2/assets?action=registerUpload",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Restli-Protocol-Version": "2.0.0",
        },
        body: JSON.stringify({
          registerUploadRequest: {
            recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
            owner,
            serviceRelationships: [
              {
                relationshipType: "OWNER",
                identifier: "urn:li:userGeneratedContent",
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!register.ok) return null;
    const data = (await register.json()) as {
      value?: {
        asset?: string;
        uploadMechanism?: Record<string, { uploadUrl?: string }>;
      };
    };
    const uploadUrl =
      data.value?.uploadMechanism?.[
        "com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"
      ]?.uploadUrl;
    // The token goes to this URL, so it must stay on linkedin.com.
    if (!uploadUrl || !new URL(uploadUrl).hostname.endsWith(".linkedin.com")) {
      return null;
    }
    const upload = await fetch(uploadUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: new Uint8Array(Buffer.from(base64, "base64")),
      signal: AbortSignal.timeout(20_000),
    });
    return upload.ok ? (data.value?.asset ?? null) : null;
  }

  public async publish(params: {
    accessToken: string;
    caption: string;
    mediaUrl?: string | null;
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

      const author = `urn:li:person:${profile.sub}`;
      // LinkedIn takes raster images only; the labeled SVG preview is left out.
      const image = params.mediaUrl?.match(
        /^data:image\/(?:png|jpeg|gif);base64,(.+)$/,
      )?.[1];
      let asset: string | null = null;
      if (image) {
        asset = await this.uploadImage(params.accessToken, author, image);
        if (!asset) {
          return {
            ok: false,
            errorMessage: "Unggah gambar ke LinkedIn gagal. Coba ulang.",
          };
        }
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
          author,
          lifecycleState: "PUBLISHED",
          specificContent: {
            "com.linkedin.ugc.ShareContent": {
              shareCommentary: {
                text: textWithLink,
              },
              shareMediaCategory: asset ? "IMAGE" : "NONE",
              ...(asset
                ? { media: [{ status: "READY", media: asset }] }
                : {}),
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
  mediaUrl?: string | null;
  attributionUrl?: string | null;
}): Promise<LinkedInPublishResult> {
  return defaultLinkedInPublisher.publish(params);
}
