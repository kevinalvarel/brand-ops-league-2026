import { NextResponse } from "next/server";

import { defaultLeadService } from "@/lib/leads/lead-service";
import { ApiController } from "@/lib/server/api-handler";
import { scrapeLeadsSchema } from "@/lib/validations/leads";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "leads:scrape",
        limit: 5,
        windowMs: 5 * 60 * 1000,
        message:
          "Batas permintaan ekstrak situs tercapai. Tunggu sebentar sebelum mencoba lagi.",
      },
      guestQuota: {
        action: "scrape",
        message:
          "Kuota harian ekstrak situs untuk sesi tamu telah tercapai.",
      },
    });

    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      scrapeLeadsSchema,
      rawBody,
      "Validasi URL target gagal.",
    );

    const result = await defaultLeadService.scrapeUrls(brand, input);
    return NextResponse.json(result);
  });
}
