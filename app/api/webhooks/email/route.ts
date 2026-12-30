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
  emailWebhookPayloadSchema,
  WebhookSignatureVerifier,
} from "@/lib/webhooks/signature";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { emailWebhookSecret } = getServerEnv();
    if (!emailWebhookSecret) {
      throw new ServiceUnavailableError(
        "EMAIL_WEBHOOK_SECRET belum dikonfigurasi di server.",
      );
    }

    const rawBody = await request.text();
    const signature = request.headers.get("x-webhook-signature");

    if (
      !WebhookSignatureVerifier.verifyHmacSha256({
        rawBody,
        headerSignature: signature,
        secret: emailWebhookSecret,
      })
    ) {
      throw new UnauthorizedError("Signature webhook Email tidak valid.");
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      throw new BadRequestError("Payload JSON webhook tidak valid.");
    }

    const data = ApiController.validate(
      emailWebhookPayloadSchema,
      jsonBody,
      "Format payload webhook Email tidak sesuai.",
    );

    const result = await defaultInboundWebhookProcessor.process({
      channel: "email",
      brandId: data.brandId,
      messageId: data.messageId,
      contactIdentifier: data.fromEmail,
      senderName: data.senderName,
      subject: data.subject,
      body: data.body,
      inboundAt: new Date(),
    });

    return NextResponse.json(result);
  });
}
