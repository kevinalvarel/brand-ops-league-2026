import type { z } from "zod";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export interface GeminiJsonCallOptions<TSchema extends z.ZodType> {
  systemPrompt: string;
  userPrompt: string;
  schema: TSchema;
  timeoutMs?: number;
  temperature?: number;
  model?: string;
}

export type GeminiJsonCallResult<T> =
  | {
      ok: true;
      data: T;
      model: string;
      latencyMs: number;
    }
  | {
      ok: false;
      error: string;
      model: string;
      latencyMs: number;
    };

export type GeminiSearchResult =
  | {
      ok: true;
      text: string;
      /** Google requires these to be shown next to grounded results. */
      suggestionsHtml: string | null;
      sources: Array<{ title: string; uri: string }>;
      model: string;
    }
  | { ok: false; error: string; model: string };

export interface GeminiImageCallResult {
  ok: boolean;
  dataUrl?: string;
  mimeType?: string;
  model: string;
  latencyMs: number;
  error?: string;
}

/**
 * Encapsulates direct Gemini REST API calls with Zod structured output
 * validation, prompt-injection delimiter escaping, and bounded timeouts.
 */
export class GeminiClient {
  public isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }

  public getModelName(): string {
    return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  }

  public getImageModelName(): string {
    return process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3.1-flash-image";
  }

  /**
   * Neutralizes closing delimiters so external scraped or customer text stays strictly data.
   */
  public wrapUntrustedInput(label: string, rawText: string): string {
    const safeLabel =
      label.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) || "data";
    const sanitized = rawText
      .replace(/<\/?untrusted_data[^>]*>/gi, "[blocked_tag]")
      .trim()
      .slice(0, 6000);
    return `<untrusted_data type="${safeLabel}">\n${sanitized}\n</untrusted_data>`;
  }

  private extractJsonText(raw: string): string {
    const trimmed = raw.trim();
    if (trimmed.startsWith("```")) {
      return trimmed
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
    }
    return trimmed;
  }

  private buildEndpoint(model: string, apiKey: string): string {
    return `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  }

  public async callJson<TSchema extends z.ZodType>(
    options: GeminiJsonCallOptions<TSchema>,
  ): Promise<GeminiJsonCallResult<z.infer<TSchema>>> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = options.model ?? this.getModelName();
    const startedAt = Date.now();

    if (!apiKey) {
      return {
        ok: false,
        error: "GEMINI_API_KEY belum dikonfigurasi.",
        model,
        latencyMs: 0,
      };
    }

    const endpoint = this.buildEndpoint(model, apiKey);
    const timeoutMs = options.timeoutMs ?? 12_000;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: options.systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: options.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: options.temperature ?? 0.2,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      const latencyMs = Date.now() - startedAt;

      if (!response.ok) {
        const errorText = (await response.text().catch(() => "")).slice(0, 240);
        return {
          ok: false,
          error: `Gemini API HTTP ${response.status}: ${errorText || response.statusText}`,
          model,
          latencyMs,
        };
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const rawText =
        payload.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("")
          .trim() ?? "";

      if (!rawText) {
        return {
          ok: false,
          error: "Gemini API mengembalikan respons kosong.",
          model,
          latencyMs,
        };
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(this.extractJsonText(rawText));
      } catch {
        return {
          ok: false,
          error: "Output Gemini tidak berupa JSON yang valid.",
          model,
          latencyMs,
        };
      }

      const validated = options.schema.safeParse(parsedJson);
      if (!validated.success) {
        return {
          ok: false,
          error: `Validasi Zod gagal: ${validated.error.issues[0]?.message ?? "struktur tidak sesuai"}`,
          model,
          latencyMs,
        };
      }

      return {
        ok: true,
        data: validated.data,
        model,
        latencyMs,
      };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal menghubungi Gemini API.",
        model,
        latencyMs: Date.now() - startedAt,
      };
    }
  }

  /** Google Search grounding. Plain text only: JSON mode silently turns grounding off. */
  public async callSearch(
    prompt: string,
    timeoutMs = 20_000,
  ): Promise<GeminiSearchResult> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = this.getModelName();
    if (!apiKey) {
      return { ok: false, error: "GEMINI_API_KEY belum dikonfigurasi.", model };
    }
    try {
      const response = await fetch(this.buildEndpoint(model, apiKey), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        return { ok: false, error: `Gemini API HTTP ${response.status}`, model };
      }
      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
          groundingMetadata?: {
            searchEntryPoint?: { renderedContent?: string };
            groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
          };
        }>;
      };
      const candidate = payload.candidates?.[0];
      const grounding = candidate?.groundingMetadata;
      return {
        ok: true,
        text:
          candidate?.content?.parts?.map((part) => part.text ?? "").join("") ??
          "",
        suggestionsHtml: grounding?.searchEntryPoint?.renderedContent ?? null,
        sources: (grounding?.groundingChunks ?? []).flatMap(({ web }) =>
          web?.uri?.startsWith("https://")
            ? [{ title: web.title ?? web.uri, uri: web.uri }]
            : [],
        ),
        model,
      };
    } catch {
      return { ok: false, error: "Gagal menghubungi Gemini API.", model };
    }
  }

  public async callImage(params: {
    prompt: string;
    timeoutMs?: number;
    model?: string;
  }): Promise<GeminiImageCallResult> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = params.model ?? this.getImageModelName();
    const startedAt = Date.now();

    if (!apiKey) {
      return {
        ok: false,
        error: "GEMINI_API_KEY belum dikonfigurasi.",
        model,
        latencyMs: 0,
      };
    }

    const endpoint = this.buildEndpoint(model, apiKey);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: params.prompt }],
            },
          ],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
          },
        }),
        signal: AbortSignal.timeout(params.timeoutMs ?? 20_000),
      });

      const latencyMs = Date.now() - startedAt;

      if (!response.ok) {
        const errorText = (await response.text().catch(() => "")).slice(0, 240);
        return {
          ok: false,
          error: `Gemini Image HTTP ${response.status}: ${errorText || response.statusText}`,
          model,
          latencyMs,
        };
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }>;
          };
        }>;
      };

      const parts = payload.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        const inline = part.inlineData ?? part.inline_data;
        const mimeType =
          (part.inlineData?.mimeType ?? part.inline_data?.mime_type) ||
          "image/png";
        if (inline?.data && mimeType.startsWith("image/")) {
          return {
            ok: true,
            dataUrl: `data:${mimeType};base64,${inline.data}`,
            mimeType,
            model,
            latencyMs,
          };
        }
      }

      return {
        ok: false,
        error: "Respons model tidak menyertakan payload gambar.",
        model,
        latencyMs,
      };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal menghubungi model gambar Gemini.",
        model,
        latencyMs: Date.now() - startedAt,
      };
    }
  }
}

export const defaultGeminiClient = new GeminiClient();

export function isGeminiConfigured(): boolean {
  return defaultGeminiClient.isConfigured();
}

export function getGeminiModelName(): string {
  return defaultGeminiClient.getModelName();
}

export function getGeminiImageModelName(): string {
  return defaultGeminiClient.getImageModelName();
}

export function wrapUntrustedInput(label: string, rawText: string): string {
  return defaultGeminiClient.wrapUntrustedInput(label, rawText);
}

export async function callGeminiJson<TSchema extends z.ZodType>(
  options: GeminiJsonCallOptions<TSchema>,
): Promise<GeminiJsonCallResult<z.infer<TSchema>>> {
  return defaultGeminiClient.callJson(options);
}

export async function callGeminiImage(params: {
  prompt: string;
  timeoutMs?: number;
  model?: string;
}): Promise<GeminiImageCallResult> {
  return defaultGeminiClient.callImage(params);
}
