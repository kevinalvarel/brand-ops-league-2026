import { z } from "zod";

import {
  defaultKvStore,
  type UpstashKvStore,
} from "@/lib/rate-limit";
import type { ContentChannelValue, StudioFactRef } from "@/lib/validations/content";
import { BaseAgent } from "./base-agent";
import {
  defaultGeminiClient,
  type GeminiClient,
  type GeminiJsonCallOptions,
} from "./gemini";

const aiCaptionVariationsSchema = z.object({
  variations: z
    .array(
      z.object({
        angle: z.string().trim().min(2).max(80),
        caption: z.string().trim().min(15).max(1600),
        citedFactIds: z.array(z.string().trim()).max(8),
      }),
    )
    .min(2)
    .max(4),
});

export interface CaptionVariationItem {
  angle: string;
  caption: string;
  citedFactIds: string[];
}

export interface CaptionVariationsInput {
  brandName: string;
  toneOfVoice: string | null;
  channel: ContentChannelValue;
  currentCaption: string;
  facts: StudioFactRef[];
  angle?: string;
  rules?: string[];
}

export interface CaptionVariationsResult {
  variations: CaptionVariationItem[];
  mode: "agent_gemini" | "deterministic_fallback";
  model: string;
  latencyMs: number;
  fallbackReason?: string;
}

export interface StoredMediaJobState {
  jobId: string;
  draftId: string;
  status: "queued" | "processing" | "completed" | "failed";
  progress: number;
  mode: "gemini_image" | "demo_fallback";
  message: string;
  mediaUrl: string | null;
  model: string;
  updatedAt: string;
}

export class CaptionVariationAgent extends BaseAgent<
  CaptionVariationsInput,
  typeof aiCaptionVariationsSchema,
  CaptionVariationsResult
> {
  protected buildPrompt(
    input: CaptionVariationsInput,
  ): GeminiJsonCallOptions<typeof aiCaptionVariationsSchema> {
    return {
      systemPrompt: [
        "Anda adalah penulis konten B2B BrandOps dalam bahasa Indonesia.",
        "Buat 3 variasi caption siap pakai yang 100% berpegang pada daftar brand_facts resmi.",
        "Aturan wajib:",
        "1. Dilarang mengarang harga, angka SLA, diskon, atau klaim yang tidak ada di brand_facts.",
        "2. Setiap variasi wajib mencantumkan citedFactIds yang valid dari daftar brand_facts.",
        "3. Sesuaikan panjang dan format dengan kanal target.",
        "4. Hindari buzzword AI dan jangan gunakan karakter em-dash (—).",
        "5. Kembalikan JSON: { variations: [{ angle, caption, citedFactIds }] }.",
      ].join("\n"),
      userPrompt: [
        `Brand: ${input.brandName}`,
        `Kanal: ${input.channel}`,
        `Gaya bahasa: ${input.toneOfVoice ?? "Lugas, berbasis data, ramah B2B"}`,
        `Arahan tambahan: ${input.angle?.trim() || "Tampilkan sudut pandang edukatif, efisiensi operasional, dan ajakan konsultasi"}`,
        this.serializeRules(input.rules ?? []),
        `Caption saat ini:\n${this.gemini.wrapUntrustedInput("current_caption", input.currentCaption)}`,
        `Fakta resmi brand_facts:\n${this.serializeFacts(input.facts)}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      schema: aiCaptionVariationsSchema,
      timeoutMs: 12_000,
      temperature: 0.4,
    };
  }

  protected postProcess(
    input: CaptionVariationsInput,
    data: z.infer<typeof aiCaptionVariationsSchema>,
    meta: { model: string; latencyMs: number },
  ): CaptionVariationsResult {
    const variations = data.variations.slice(0, 3).map((item) => {
      const validIds = this.filterValidFactIds(item.citedFactIds, input.facts);
      if (validIds.length === 0 && input.facts[0]) {
        validIds.push(input.facts[0].id);
      }
      return {
        angle: item.angle,
        caption: item.caption,
        citedFactIds: validIds,
      };
    });

    return {
      variations,
      mode: "agent_gemini",
      model: meta.model,
      latencyMs: meta.latencyMs,
    };
  }

  protected buildFallback(
    input: CaptionVariationsInput,
    meta: { model: string; latencyMs: number; error: string },
  ): CaptionVariationsResult {
    const fact1 = input.facts[0];
    const fact2 = input.facts[1] ?? fact1;
    const fallbackVariations: CaptionVariationItem[] = [
      {
        angle: "Fokus Efisiensi Biaya",
        caption: fact1
          ? `${input.brandName} menghadirkan standar layanan terukur: ${fact1.value} Hubungi tim kami untuk penyesuaian rute distribusi bisnis Anda.`
          : input.currentCaption,
        citedFactIds: fact1 ? [fact1.id] : [],
      },
      {
        angle: "Fokus Keandalan Operasional",
        caption: fact2
          ? `Kepastian operasional penting untuk bisnis B2B. ${fact2.value} Diskusikan kebutuhan pengiriman rutin bersama tim ${input.brandName}.`
          : input.currentCaption,
        citedFactIds: fact2 ? [fact2.id] : [],
      },
      {
        angle: "Ringkas untuk Pengambil Keputusan",
        caption:
          fact1 && fact2 && fact1.id !== fact2.id
            ? `Ringkasan layanan ${input.brandName}: ${fact1.value} ${fact2.value}`
            : input.currentCaption,
        citedFactIds: Array.from(
          new Set(
            [fact1?.id, fact2?.id].filter((id): id is string => Boolean(id)),
          ),
        ),
      },
    ];

    return {
      variations: fallbackVariations,
      mode: "deterministic_fallback",
      model: meta.model,
      latencyMs: meta.latencyMs,
      fallbackReason: meta.error,
    };
  }
}

export class MediaAssetGenerator {
  constructor(
    private readonly gemini: GeminiClient = defaultGeminiClient,
    private readonly kvStore: UpstashKvStore = defaultKvStore,
  ) {}

  public static keyForJob(jobId: string): string {
    return `brandops:media-job:${jobId}`;
  }

  public async getJobState(jobId: string): Promise<StoredMediaJobState | null> {
    return this.kvStore.getJson<StoredMediaJobState>(
      MediaAssetGenerator.keyForJob(jobId),
    );
  }

  public async queueJob(
    jobId: string,
    draftId: string,
  ): Promise<StoredMediaJobState> {
    const state: StoredMediaJobState = {
      jobId,
      draftId,
      status: "queued",
      progress: 10,
      mode: "gemini_image",
      message: "Job gambar masuk antrean.",
      mediaUrl: null,
      model: this.gemini.getImageModelName(),
      updatedAt: new Date().toISOString(),
    };
    await this.kvStore.setJson(MediaAssetGenerator.keyForJob(jobId), state, 3600);
    return state;
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  private buildLabeledSvgPreviewDataUrl(params: {
    brandName: string;
    channel: string;
    brief: string;
    primaryColor: string;
    accentColor: string;
  }): string {
    const safeBrand = this.escapeXml(params.brandName.slice(0, 44));
    const safeChannel = this.escapeXml(params.channel.toUpperCase());
    const rawSummary = params.brief.trim() || "Pratinjau visual konten B2B";
    const line1 = this.escapeXml(rawSummary.slice(0, 52));
    const line2 = this.escapeXml(rawSummary.slice(52, 104));
    const bg = /^#[0-9a-fA-F]{6}$/.test(params.primaryColor)
      ? params.primaryColor
      : "#171717";
    const accent = /^#[0-9a-fA-F]{6}$/.test(params.accentColor)
      ? params.accentColor
      : "#b91c1c";

    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">`,
      `<rect width="800" height="450" fill="${bg}"/>`,
      `<rect x="44" y="44" width="712" height="362" rx="18" fill="#ffffff" fill-opacity="0.06" stroke="#ffffff" stroke-opacity="0.16"/>`,
      `<rect x="72" y="76" width="128" height="30" rx="6" fill="${accent}"/>`,
      `<text x="86" y="96" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600">${safeChannel}</text>`,
      `<text x="72" y="168" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="32" font-weight="700">${safeBrand}</text>`,
      `<text x="72" y="220" fill="#e5e5e5" font-family="system-ui, -apple-system, sans-serif" font-size="20">${line1}</text>`,
      line2
        ? `<text x="72" y="252" fill="#d4d4d4" font-family="system-ui, -apple-system, sans-serif" font-size="20">${line2}</text>`
        : "",
      `<text x="72" y="366" fill="#a3a3a3" font-family="monospace" font-size="13">Pratinjau Simulasi (Fallback Visual BrandOps)</text>`,
      `</svg>`,
    ].join("");

    const base64 = Buffer.from(svg, "utf8").toString("base64");
    return `data:image/svg+xml;base64,${base64}`;
  }

  public async executeJob(params: {
    jobId: string;
    draftId: string;
    brandName: string;
    channel: ContentChannelValue;
    caption: string;
    brief?: string;
    primaryColor?: string;
    accentColor?: string;
  }): Promise<StoredMediaJobState> {
    const key = MediaAssetGenerator.keyForJob(params.jobId);
    const nowIso = new Date().toISOString();

    await this.kvStore.setJson(
      key,
      {
        jobId: params.jobId,
        draftId: params.draftId,
        status: "processing",
        progress: 45,
        mode: "gemini_image",
        message: "Membuat aset visual melalui model gambar Gemini...",
        mediaUrl: null,
        model: this.gemini.getImageModelName(),
        updatedAt: nowIso,
      } satisfies StoredMediaJobState,
      3600,
    );

    const visualPrompt = [
      `Create a clean, modern B2B editorial visual banner (16:9 landscape, no cluttered text overlays) for Indonesian B2B company "${params.brandName}".`,
      `Target channel: ${params.channel}.`,
      `Brand palette accents: ${params.primaryColor ?? "#171717"} and ${params.accentColor ?? "#b91c1c"}.`,
      `Content context: ${params.caption.slice(0, 260)}`,
      params.brief?.trim() ? `Visual direction: ${params.brief.trim()}` : "",
      "Photography/editorial graphic style: realistic industrial/B2B operations scene, clean framing, high contrast, professional lighting.",
    ]
      .filter(Boolean)
      .join(" ");

    const imageResult = await this.gemini.callImage({
      prompt: visualPrompt,
      timeoutMs: 18_000,
    });

    if (imageResult.ok && imageResult.dataUrl) {
      const completed: StoredMediaJobState = {
        jobId: params.jobId,
        draftId: params.draftId,
        status: "completed",
        progress: 100,
        mode: "gemini_image",
        message: `Aset gambar berhasil dibuat menggunakan ${imageResult.model}.`,
        mediaUrl: imageResult.dataUrl,
        model: imageResult.model,
        updatedAt: new Date().toISOString(),
      };
      await this.kvStore.setJson(key, completed, 3600);
      return completed;
    }

    const fallbackMediaUrl = this.buildLabeledSvgPreviewDataUrl({
      brandName: params.brandName,
      channel: params.channel,
      brief: params.brief?.trim() || params.caption.slice(0, 96),
      primaryColor: params.primaryColor ?? "#171717",
      accentColor: params.accentColor ?? "#b91c1c",
    });

    const fallbackState: StoredMediaJobState = {
      jobId: params.jobId,
      draftId: params.draftId,
      status: "completed",
      progress: 100,
      mode: "demo_fallback",
      message: `Pratinjau simulasi dibuat (fallback otomatis: ${imageResult.error ?? "model gambar belum tersedia"}).`,
      mediaUrl: fallbackMediaUrl,
      model: imageResult.model,
      updatedAt: new Date().toISOString(),
    };

    await this.kvStore.setJson(key, fallbackState, 3600);
    return fallbackState;
  }
}

export const defaultCaptionVariationAgent = new CaptionVariationAgent();
export const defaultMediaAssetGenerator = new MediaAssetGenerator();

export function mediaJobRedisKey(jobId: string): string {
  return MediaAssetGenerator.keyForJob(jobId);
}

export async function getStoredMediaJobState(
  jobId: string,
): Promise<StoredMediaJobState | null> {
  return defaultMediaAssetGenerator.getJobState(jobId);
}

export async function generateCaptionVariations(
  params: CaptionVariationsInput,
): Promise<CaptionVariationsResult> {
  return defaultCaptionVariationAgent.run(params);
}

export async function executeMediaAssetJob(params: {
  jobId: string;
  draftId: string;
  brandName: string;
  channel: ContentChannelValue;
  caption: string;
  brief?: string;
  primaryColor?: string;
  accentColor?: string;
}): Promise<StoredMediaJobState> {
  return defaultMediaAssetGenerator.executeJob(params);
}
