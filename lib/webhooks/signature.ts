import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Constant-time HMAC-SHA256 verifier for inbound WhatsApp and Email webhooks.
 */
export class WebhookSignatureVerifier {
  public static verifyHmacSha256(params: {
    rawBody: string;
    headerSignature: string | null;
    secret: string;
    requireSha256Prefix?: boolean;
  }): boolean {
    if (!params.headerSignature || !params.secret) {
      return false;
    }

    let providedHex = params.headerSignature.trim().toLowerCase();
    if (providedHex.startsWith("sha256=")) {
      providedHex = providedHex.slice("sha256=".length);
    } else if (params.requireSha256Prefix) {
      return false;
    }

    if (!/^[0-9a-f]{64}$/.test(providedHex)) {
      return false;
    }

    const expectedHex = createHmac("sha256", params.secret)
      .update(params.rawBody, "utf8")
      .digest("hex");

    const providedBuf = Buffer.from(providedHex, "hex");
    const expectedBuf = Buffer.from(expectedHex, "hex");

    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }

    return timingSafeEqual(providedBuf, expectedBuf);
  }
}

export function verifyHmacSha256Signature(params: {
  rawBody: string;
  headerSignature: string | null;
  secret: string;
  requireSha256Prefix?: boolean;
}): boolean {
  return WebhookSignatureVerifier.verifyHmacSha256(params);
}

export const whatsappWebhookPayloadSchema = z.object({
  brandId: z.uuid("ID brand tidak valid."),
  messageId: z.string().trim().min(2).max(120),
  fromPhone: z.string().trim().min(6).max(32),
  senderName: z.string().trim().min(2).max(120).optional(),
  body: z.string().trim().min(1).max(2000),
  timestamp: z.string().trim().optional(),
});

export const emailWebhookPayloadSchema = z.object({
  brandId: z.uuid("ID brand tidak valid."),
  messageId: z.string().trim().min(2).max(160),
  fromEmail: z.email("Alamat email pengirim tidak valid.").toLowerCase(),
  senderName: z.string().trim().min(2).max(120).optional(),
  subject: z.string().trim().max(200).optional(),
  body: z.string().trim().min(1).max(5000),
});
