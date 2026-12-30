import { NextResponse } from "next/server";

import { getServerEnv } from "@/lib/env";
import { defaultInboundWebhookProcessor } from "@/lib/inbox/webhook-processor";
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
