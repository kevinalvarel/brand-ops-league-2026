import { NextResponse } from "next/server";

import { defaultLeadService } from "@/lib/leads/lead-service";
import { ApiController } from "@/lib/server/api-handler";
import { discoverLeadsSchema } from "@/lib/validations/leads";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "leads:discover",
        limit: 5,
        windowMs: 5 * 60 * 1000,
        message: "Batas pencarian perusahaan tercapai. Tunggu sebentar.",
      },
      guestQuota: {
        action: "scrape",
        message: "Kuota harian pencarian untuk sesi tamu telah tercapai.",
      },
    });
    const input = ApiController.validate(
      discoverLeadsSchema,
      await ApiController.parseJsonBody(request),
      "Kriteria pencarian tidak valid.",
    );
    return NextResponse.json(
      await defaultLeadService.discoverCompanies(brand, input.query),
    );
  });
}
