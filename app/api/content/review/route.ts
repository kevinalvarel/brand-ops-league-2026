import { NextResponse } from "next/server";

import { defaultContentStudioService } from "@/lib/content/studio-service";
import { ApiController } from "@/lib/server/api-handler";
import { draftReviewSchema } from "@/lib/validations/content";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "content:review",
        limit: 10,
        windowMs: 5 * 60 * 1000,
        message: "Batas uji draf tercapai. Tunggu sebentar.",
      },
      guestQuota: {
        action: "ai_agent",
        message: "Kuota harian agen untuk sesi tamu telah tercapai.",
      },
    });
    const input = ApiController.validate(
      draftReviewSchema,
      await ApiController.parseJsonBody(request),
      "Draf tidak valid untuk diuji.",
    );
    return NextResponse.json(
      await defaultContentStudioService.reviewDraft(brand, input),
    );
  });
}
