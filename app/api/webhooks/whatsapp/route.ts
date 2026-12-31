import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { messages, oauthTokens } from "@/db/schema";
import { getServerEnv } from "@/lib/env";
import { defaultInboundWebhookProcessor } from "@/lib/inbox/webhook-processor";
import {
  metaWhatsappPayloadSchema,
  parseMetaWhatsapp,
} from "@/lib/messaging/meta-webhook";
import { ApiController } from "@/lib/server/api-handler";
import {
  BadRequestError,
  ServiceUnavailableError,
  UnauthorizedError,
} from "@/lib/server/errors";
import {
  WebhookSignatureVerifier,
  whatsappWebhookPayloadSchema,
} from "@/lib/webhooks/signature";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const verifyToken = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const { whatsappWebhookVerifyToken } = getServerEnv();

  if (!whatsappWebhookVerifyToken) {
    return NextResponse.json(
      { error: "WHATSAPP_WEBHOOK_VERIFY_TOKEN belum dikonfigurasi." },
      { status: 503 },
    );
  }

  if (mode === "subscribe" && verifyToken === whatsappWebhookVerifyToken) {
    return new Response(challenge ?? "", { status: 200 });
  }

  return NextResponse.json(
    { error: "Verifikasi webhook WhatsApp gagal." },
    { status: 403 },
  );
}

/** Routes Meta Cloud API events to the brand that owns the phone number ID. */
async function processMetaEvents(body: unknown) {
  const data = ApiController.validate(
    metaWhatsappPayloadSchema,
    body,
    "Format payload webhook WhatsApp tidak sesuai.",
  );
  const { messages: inbound, failures } = parseMetaWhatsapp(data);
  let processed = 0;

  for (const message of inbound) {
    const [owner] = await getDb()
      .select({ brandId: oauthTokens.brandId })
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.provider, "whatsapp"),
          eq(oauthTokens.externalId, message.phoneNumberId),
          isNull(oauthTokens.revokedAt),
        ),
      )
      .orderBy(desc(oauthTokens.createdAt))
      .limit(1);
    // Unknown numbers are acknowledged so Meta does not retry forever.
    if (!owner) continue;

    await defaultInboundWebhookProcessor.process({
      channel: "whatsapp",
      brandId: owner.brandId,
      messageId: message.messageId,
      contactIdentifier: message.fromPhone,
      senderName: message.senderName,
      body: message.body,
      inboundAt: message.inboundAt,
    });
    processed += 1;
  }

  for (const failure of failures) {
    await getDb()
      .update(messages)
      .set({ deliveryStatus: "failed", deliveryError: failure.error })
      .where(eq(messages.externalId, failure.externalId));
  }

  return NextResponse.json({ ok: true, processed });
}

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { metaAppSecret } = getServerEnv();
    if (!metaAppSecret) {
      throw new ServiceUnavailableError(
        "META_APP_SECRET belum dikonfigurasi di server.",
      );
    }

    const rawBody = await request.text();
    const signature = request.headers.get("x-hub-signature-256");

    if (
      !WebhookSignatureVerifier.verifyHmacSha256({
        rawBody,
        headerSignature: signature,
        secret: metaAppSecret,
        requireSha256Prefix: true,
      })
    ) {
      throw new UnauthorizedError("Signature webhook WhatsApp tidak valid.");
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      throw new BadRequestError("Payload JSON webhook tidak valid.");
    }

    if (
      typeof jsonBody === "object" &&
      jsonBody !== null &&
      "object" in jsonBody
    ) {
      return processMetaEvents(jsonBody);
    }

    const data = ApiController.validate(
      whatsappWebhookPayloadSchema,
      jsonBody,
      "Format payload webhook WhatsApp tidak sesuai.",
    );

    const parsedDate = data.timestamp ? new Date(data.timestamp) : new Date();
    const inboundAt = Number.isNaN(parsedDate.getTime())
      ? new Date()
      : parsedDate;

    const result = await defaultInboundWebhookProcessor.process({
      channel: "whatsapp",
      brandId: data.brandId,
      messageId: data.messageId,
      contactIdentifier: data.fromPhone,
      senderName: data.senderName,
      body: data.body,
      inboundAt,
    });

    return NextResponse.json(result);
  });
}
