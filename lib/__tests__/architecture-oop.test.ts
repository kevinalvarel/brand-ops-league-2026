import { describe, expect, it } from "vitest";
import { z } from "zod";

import { BaseAgent } from "@/lib/agents/base-agent";
import { GeminiClient, type GeminiJsonCallOptions } from "@/lib/agents/gemini";
import { TokenCipher } from "@/lib/crypto";
import { GuardrailEngine } from "@/lib/guardrails/policy";
import {
  ConflictError,
  RateLimitError,
  ValidationError,
} from "@/lib/server/errors";

class EchoTestAgent extends BaseAgent<
  { text: string; blocked?: boolean },
  z.ZodObject<{ reply: z.ZodString; citedFactIds: z.ZodArray<z.ZodString> }>,
  { mode: "ok" | "guarded" | "fallback"; reply: string; cited: string[] }
> {
  private readonly schema = z.object({
    reply: z.string(),
    citedFactIds: z.array(z.string()),
  });

  protected override preGuard(input: { text: string; blocked?: boolean }) {
    if (input.blocked) {
      return { mode: "guarded" as const, reply: "blocked", cited: [] };
    }
    return null;
  }

  protected buildPrompt(input: {
    text: string;
  }): GeminiJsonCallOptions<typeof this.schema> {
    return {
      systemPrompt: "sys",
      userPrompt: this.gemini.wrapUntrustedInput("test", input.text),
      schema: this.schema,
    };
  }

  protected postProcess(
    _input: { text: string },
    data: { reply: string; citedFactIds: string[] },
  ) {
    return {
      mode: "ok" as const,
      reply: data.reply,
      cited: this.filterValidFactIds(data.citedFactIds, [
        { id: "fact-1" },
        { id: "fact-2" },
      ]),
    };
  }

  protected buildFallback(input: { text: string }) {
    return {
      mode: "fallback" as const,
      reply: `fallback:${input.text}`,
      cited: [],
    };
  }
}

describe("OOP Architecture Core Classes", () => {
  it("serializes AppHttpError subclasses with proper HTTP status and headers", async () => {
    const valErr = new ValidationError("Bad input", { name: ["Required"] });
    const valRes = valErr.toResponse();
    expect(valRes.status).toBe(400);
    expect(await valRes.json()).toEqual({
      error: "Bad input",
      fieldErrors: { name: ["Required"] },
    });

    const conflictRes = new ConflictError(
      "Wait",
      { waitSeconds: 12 },
      { "Retry-After": "12" },
    ).toResponse();
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.headers.get("Retry-After")).toBe("12");

    const rateRes = new RateLimitError(
      {
        allowed: false,
        limit: 5,
        remaining: 0,
        retryAfterSeconds: 30,
        backend: "memory",
      },
      "Too many",
    ).toResponse();
    expect(rateRes.status).toBe(429);
    expect(rateRes.headers.get("X-RateLimit-Limit")).toBe("5");
  });

  it("supports TokenCipher instance key caching and round-trip encryption", () => {
    const key = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const cipher = new TokenCipher(key);
    const encrypted = cipher.encrypt("secret-token-value");
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(cipher.decrypt(encrypted)).toBe("secret-token-value");
  });

  it("evaluates composite auto-reply guardrails via GuardrailEngine", () => {
    const engine = new GuardrailEngine();
    expect(
      engine.canAutoReply({
        automationPaused: false,
        optOut: false,
        conversationAutomationEnabled: true,
      }),
    ).toBe(true);
    expect(
      engine.canAutoReply({
        automationPaused: true,
        optOut: false,
        conversationAutomationEnabled: true,
      }),
    ).toBe(false);
    expect(
      engine.canAutoReply({
        automationPaused: false,
        optOut: true,
        conversationAutomationEnabled: true,
      }),
    ).toBe(false);
  });

  it("executes BaseAgent template flow with preGuard, postProcess fact filtering, and fallback", async () => {
    const fakeGemini = {
      wrapUntrustedInput: (l: string, t: string) =>
        new GeminiClient().wrapUntrustedInput(l, t),
      callJson: async () => ({
        ok: true as const,
        data: { reply: "ok", citedFactIds: ["fact-1", "fake-id"] },
        model: "mock-model",
        latencyMs: 5,
      }),
    } as unknown as GeminiClient;

    const agent = new EchoTestAgent(fakeGemini);
    const guarded = await agent.run({ text: "hi", blocked: true });
    expect(guarded.mode).toBe("guarded");

    const okResult = await agent.run({ text: "hi" });
    expect(okResult).toEqual({
      mode: "ok",
      reply: "ok",
      cited: ["fact-1"],
    });

    const failingGemini = {
      wrapUntrustedInput: (l: string, t: string) =>
        new GeminiClient().wrapUntrustedInput(l, t),
      callJson: async () => ({
        ok: false as const,
        error: "timeout",
        model: "mock-model",
        latencyMs: 10,
      }),
    } as unknown as GeminiClient;
    const fallbackAgent = new EchoTestAgent(failingGemini);
    const fb = await fallbackAgent.run({ text: "hello" });
    expect(fb).toEqual({
      mode: "fallback",
      reply: "fallback:hello",
      cited: [],
    });
  });
});
