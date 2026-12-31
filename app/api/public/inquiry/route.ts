import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { attributionLinks } from "@/db/schema";
import { defaultInboundWebhookProcessor } from "@/lib/inbox/webhook-processor";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { ApiController } from "@/lib/server/api-handler";
import { NotFoundError } from "@/lib/server/errors";
import { inquirySchema } from "@/lib/validations/inquiry";

/** Unauthenticated: the form behind a tracked link. It never sends anything outbound. */
export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const rate = await checkRateLimit({
      key: `inquiry:${getClientIp(request)}`,
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate, "Terlalu banyak kiriman. Coba lagi nanti.");
    }

    const input = ApiController.validate(
      inquirySchema,
      await ApiController.parseJsonBody(request),
      "Periksa kembali isian formulir.",
    );
    if (input.company_url) {
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    const [link] = await getDb()
      .select({ brandId: attributionLinks.brandId })
      .from(attributionLinks)
      .where(eq(attributionLinks.code, input.code))
      .limit(1);
    if (!link) {
      throw new NotFoundError("Tautan tidak ditemukan.");
    }

    // Caps model usage per link even when requests rotate IP addresses.
    const perBrand = await checkRateLimit({
      key: `inquiry-brand:${link.brandId}`,
      limit: 40,
      windowMs: 60 * 60 * 1000,
    });
    if (!perBrand.allowed) {
      return rateLimitResponse(perBrand, "Formulir sedang ramai. Coba lagi nanti.");
    }

    await defaultInboundWebhookProcessor.process({
      channel: input.email ? "email" : "whatsapp",
      brandId: link.brandId,
      messageId: `form-${randomUUID()}`,
      contactIdentifier: input.email || input.phone,
      senderName: input.name,
      body: input.message,
      inboundAt: new Date(),
      source: "form",
      attributionCode: input.code,
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  });
}
