import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  emailWebhookPayloadSchema,
  verifyHmacSha256Signature,
  whatsappWebhookPayloadSchema,
} from "../webhooks/signature";

describe("Webhook HMAC verification & Zod schemas", () => {
  it("verifies valid sha256 signatures and rejects tampered payloads", () => {
    const secret = "test-webhook-secret-123";
    const body = JSON.stringify({ hello: "world" });
    const sig = createHmac("sha256", secret).update(body, "utf8").digest("hex");

    expect(
      verifyHmacSha256Signature({
        rawBody: body,
        headerSignature: `sha256=${sig}`,
        secret,
        requireSha256Prefix: true,
      }),
    ).toBe(true);

    expect(
      verifyHmacSha256Signature({
        rawBody: body,
        headerSignature: sig,
        secret,
        requireSha256Prefix: true,
      }),
    ).toBe(false);

    expect(
      verifyHmacSha256Signature({
        rawBody: '{"hello":"tampered"}',
        headerSignature: `sha256=${sig}`,
        secret,
      }),
    ).toBe(false);
  });

  it("validates WhatsApp and Email inbound payloads", () => {
    const brandId = "550e8400-e29b-41d4-a716-446655440000";

    expect(
      whatsappWebhookPayloadSchema.safeParse({
        brandId,
        messageId: "wamid.HBgNNjI4MTIzNDU",
        fromPhone: "+6281234567890",
        body: "Jam berapa operasional gudang Bekasi?",
      }).success,
    ).toBe(true);

    expect(
      emailWebhookPayloadSchema.safeParse({
        brandId,
        messageId: "msg-001",
        fromEmail: "client@perusahaan.id",
        subject: "Penawaran Kontrak",
        body: "Mohon kirim rincian tarif kontrak tahunan.",
      }).success,
    ).toBe(true);

    expect(
      emailWebhookPayloadSchema.safeParse({
        brandId,
        messageId: "msg-002",
        fromEmail: "not-an-email",
        body: "Halo",
      }).success,
    ).toBe(false);
  });
});

