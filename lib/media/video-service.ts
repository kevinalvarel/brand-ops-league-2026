import "server-only";

import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { contentDrafts } from "@/db/schema";
import type { VideoJob } from "@/db/schema/content";
import type { AccessibleBrand } from "@/lib/auth/types";
import {
  buildStoryboard,
  downloadVideo,
  isVideoFileReady,
  pollVideo,
  startVideo,
} from "@/lib/media/video";
import { checkRateLimit, peekRateLimit } from "@/lib/rate-limit";
import {
  BadGatewayError,
  ConflictError,
  NotFoundError,
  RateLimitError,
} from "@/lib/server/errors";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";

const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_MS = 15 * 60 * 1000;

export type VideoView = Omit<VideoJob, "uri">;

export interface VideoState {
  job: VideoView | null;
  mode: "model" | "storyboard";
  dailyLimit: number;
}

const dailyLimit = () => Number(process.env.VIDEO_DAILY_LIMIT) || 3;

const quotaConfig = (brandId: string) => ({
  key: `video:${brandId}`,
  limit: dailyLimit(),
  windowMs: DAY_MS,
});

// Video has no free tier, so guests only ever get a storyboard.
function videoConfig(isGuest: boolean) {
  const model = process.env.GEMINI_VIDEO_MODEL?.trim();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return !isGuest && model && apiKey ? { model, apiKey } : null;
}

// Listed field by field so the file URI never reaches the browser.
const toView = (job: VideoJob): VideoView => ({
  id: job.id,
  status: job.status,
  model: job.model,
  aspectRatio: job.aspectRatio,
  createdAt: job.createdAt,
  storyboard: job.storyboard,
  error: job.error,
});

const toState = (job: VideoJob | null, isGuest: boolean): VideoState => ({
  job: job ? toView(job) : null,
  mode: videoConfig(isGuest) ? "model" : "storyboard",
  dailyLimit: dailyLimit(),
});

const ownDraft = (brandId: string, draftId: string) =>
  and(eq(contentDrafts.id, draftId), eq(contentDrafts.brandId, brandId));

async function loadDraft(brandId: string, draftId: string) {
  const [draft] = await getDb()
    .select({
      caption: contentDrafts.caption,
      videoJob: contentDrafts.videoJob,
    })
    .from(contentDrafts)
    .where(ownDraft(brandId, draftId))
    .limit(1);
  if (!draft) {
    throw new NotFoundError("Draf tidak ditemukan.");
  }
  return draft;
}

async function saveJob(brandId: string, draftId: string, videoJob: VideoJob) {
  await getDb()
    .update(contentDrafts)
    .set({ videoJob })
    .where(ownDraft(brandId, draftId));
}

export async function createVideo(params: {
  brand: AccessibleBrand;
  isGuest: boolean;
  draftId: string;
  brief?: string;
  aspectRatio: "16:9" | "9:16";
}): Promise<VideoState> {
  const { brand, draftId, brief, aspectRatio } = params;
  const draft = await loadDraft(brand.id, draftId);
  const config = videoConfig(params.isGuest);
  const startedAtMs = Date.now();
  const base = {
    id: `vid-${randomBytes(4).toString("hex")}`,
    aspectRatio,
    createdAt: new Date().toISOString(),
  };
  let job: VideoJob;

  if (!config) {
    job = {
      ...base,
      status: "storyboard",
      model: "storyboard",
      storyboard: buildStoryboard(brand.name, draft.caption, brief),
    };
  } else {
    const previous = draft.videoJob;
    if (
      previous?.status === "processing" &&
      startedAtMs - Date.parse(previous.createdAt) < STALE_MS
    ) {
      throw new ConflictError("Video untuk draf ini masih diproses.");
    }
    const rate = await checkRateLimit(quotaConfig(brand.id));
    if (!rate.allowed) {
      throw new RateLimitError(
        rate,
        `Batas harian video tercapai (${dailyLimit()} per hari).`,
      );
    }
    const started = await startVideo({
      ...config,
      aspectRatio,
      prompt: [
        `Video pemasaran B2B untuk ${brand.name}, suasana kerja nyata dan tenang.`,
        `Pesan: ${draft.caption.slice(0, 800)}`,
        brief ? `Arahan visual: ${brief}` : "",
        "Jangan tampilkan angka, harga, atau logo yang tidak ada di pesan.",
      ]
        .filter(Boolean)
        .join("\n"),
    });
    job = {
      ...base,
      id: started.id ?? base.id,
      // A finished file may still be preparing; the next status check confirms it.
      status: started.status === "completed" ? "processing" : started.status,
      model: config.model,
      uri: started.uri,
      error: started.error,
    };
  }

  await saveJob(brand.id, draftId, job);
  await defaultExecutionTracer.record({
    brandId: brand.id,
    runPrefix: "media",
    toolName: "generate_asset",
    inputJson: { draftId, assetType: "video", aspectRatio },
    outputJson: { jobId: job.id, status: job.status, model: job.model },
    startedAtMs,
  });
  return toState(job, params.isGuest);
}

/** Null when this account cannot make real videos. */
export async function getVideoQuotaLeft(
  brandId: string,
  isGuest: boolean,
): Promise<{ remaining: number; limit: number } | null> {
  if (!videoConfig(isGuest)) return null;
  const config = quotaConfig(brandId);
  const used = await peekRateLimit(config);
  return { remaining: Math.max(0, config.limit - used), limit: config.limit };
}

/** Returns the draft's video, asking the model for progress while it runs. */
export async function getVideo(params: {
  brandId: string;
  isGuest: boolean;
  draftId: string;
}): Promise<VideoState> {
  const { brandId, draftId, isGuest } = params;
  const { videoJob: job } = await loadDraft(brandId, draftId);
  const config = videoConfig(isGuest);
  if (!job || job.status !== "processing" || !config) {
    return toState(job, isGuest);
  }

  // A saved URI means the model finished and only the file may still be preparing.
  const state = job.uri
    ? { status: "completed" as const, uri: job.uri, error: undefined, transient: false }
    : await pollVideo({ apiKey: config.apiKey, id: job.id });
  let next: VideoJob = job;
  if (state.status === "completed" && state.uri) {
    const ready = await isVideoFileReady(state.uri, config.apiKey);
    next = { ...job, uri: state.uri, status: ready ? "completed" : "processing" };
  } else if (state.status === "failed" && !state.transient) {
    next = { ...job, status: "failed", error: state.error };
  }
  if (
    next.status === "processing" &&
    Date.now() - Date.parse(job.createdAt) > STALE_MS
  ) {
    next = {
      ...next,
      status: "failed",
      error: "Video tidak selesai dalam 15 menit. Buat ulang.",
    };
  }
  if (next !== job) {
    await saveJob(brandId, draftId, next);
  }
  return toState(next, isGuest);
}

/** Proxies the file so the API key never reaches the browser. */
export async function streamVideo(params: {
  brandId: string;
  draftId: string;
  range: string | null;
}): Promise<Response> {
  const { videoJob: job } = await loadDraft(params.brandId, params.draftId);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (job?.status !== "completed" || !job.uri || !apiKey) {
    throw new NotFoundError("Video belum tersedia.");
  }
  const upstream = await downloadVideo(job.uri, apiKey, params.range);
  if (!upstream?.ok || !upstream.body) {
    throw new BadGatewayError(
      "Berkas video tidak bisa diambil. Google menghapusnya setelah beberapa waktu; buat ulang bila perlu.",
    );
  }
  const headers = new Headers({
    "Content-Type": "video/mp4",
    "Cache-Control": "private, max-age=300",
    "Accept-Ranges": "bytes",
  });
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
