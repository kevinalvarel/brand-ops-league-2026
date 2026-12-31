const API = "https://generativelanguage.googleapis.com/v1beta";
const API_HOST = "generativelanguage.googleapis.com";

export interface InteractionState {
  id?: string;
  status: "processing" | "completed" | "failed";
  uri?: string;
  error?: string;
  /** Network or server trouble: the job may still be running. */
  transient?: boolean;
}

interface VideoContent {
  type?: string;
  uri?: string;
}

/** Reads a Gemini Interactions API response for a video job. */
export function parseInteraction(json: unknown): InteractionState {
  const data = (json ?? {}) as {
    id?: string;
    status?: string;
    error?: { message?: string };
    output_video?: VideoContent;
    steps?: Array<{ content?: VideoContent[] }>;
  };

  if (data.status === "in_progress" || data.status === "queued") {
    return { id: data.id, status: "processing" };
  }
  const uri =
    data.output_video?.uri ??
    data.steps
      ?.flatMap((step) => step.content ?? [])
      .find((content) => content.type === "video" && content.uri)?.uri;
  if (data.status === "completed" && uri) {
    return { id: data.id, status: "completed", uri };
  }
  return {
    id: data.id,
    status: "failed",
    error:
      data.error?.message?.slice(0, 240) ??
      "Model tidak mengembalikan video.",
  };
}

async function call(
  url: string,
  apiKey: string,
  init?: RequestInit,
): Promise<InteractionState> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    if (!response.ok) {
      return {
        status: "failed",
        transient: response.status === 429 || response.status >= 500,
        error: `Gemini Video HTTP ${response.status}: ${json?.error?.message?.slice(0, 200) ?? response.statusText}`,
      };
    }
    return parseInteraction(json);
  } catch {
    return {
      status: "failed",
      transient: true,
      error: "Koneksi ke model video gagal.",
    };
  }
}

export function startVideo(params: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: "16:9" | "9:16";
}): Promise<InteractionState> {
  return call(`${API}/interactions`, params.apiKey, {
    method: "POST",
    body: JSON.stringify({
      model: params.model,
      input: params.prompt,
      background: true,
      store: true,
      // Duration and resolution are pinned so one click has a predictable cost.
      response_format: {
        type: "video",
        delivery: "uri",
        aspect_ratio: params.aspectRatio,
        resolution: "720p",
        duration: "8s",
      },
    }),
  });
}

export function pollVideo(params: {
  apiKey: string;
  id: string;
}): Promise<InteractionState> {
  return call(
    `${API}/interactions/${encodeURIComponent(params.id)}`,
    params.apiKey,
  );
}

const fileNameOf = (uri: string) =>
  uri.match(/(?:^|\/)files\/([A-Za-z0-9_-]+)/)?.[1] ?? null;

/** A URI delivery can finish before the file is ready to download. */
export async function isVideoFileReady(
  uri: string,
  apiKey: string,
): Promise<boolean> {
  const name = fileNameOf(uri);
  if (!name) return true;
  try {
    const response = await fetch(`${API}/files/${name}`, {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(10_000),
    });
    const file = (await response.json().catch(() => null)) as {
      state?: string;
    } | null;
    return !file?.state || file.state === "ACTIVE";
  } catch {
    return false;
  }
}

/** Downloads the file. The API key is only ever sent to Google's API host. */
export async function downloadVideo(
  uri: string,
  apiKey: string,
  range: string | null,
): Promise<Response | null> {
  const name = fileNameOf(uri);
  const url = new URL(
    name && (uri.startsWith("files/") || uri.startsWith(API))
      ? `${API}/files/${name}:download`
      : uri,
  );
  if (url.protocol !== "https:" || url.hostname !== API_HOST) return null;
  url.searchParams.set("alt", "media");
  return fetch(url, {
    headers: {
      "x-goog-api-key": apiKey,
      ...(range ? { Range: range } : {}),
    },
  });
}

/** Three scenes built from the caption, shown when no video model is enabled. */
export function buildStoryboard(
  brandName: string,
  caption: string,
  brief?: string,
): string[] {
  const sentences = caption
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  return [
    `Pembuka (0-2 detik): ${brief?.trim() || `suasana kerja ${brandName}`}.`,
    `Isi (2-6 detik): teks layar "${sentences[0] ?? caption}"`,
    `Penutup (6-8 detik): ${sentences[1] ? `teks layar "${sentences[1]}" lalu ` : ""}nama ${brandName} dan ajakan menghubungi.`,
  ];
}
