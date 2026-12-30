import { NextResponse } from "next/server";
import { z } from "zod";

import { defaultBrandHubService } from "@/lib/brand-hub/brand-service";
import { ApiController } from "@/lib/server/api-handler";
import { isValidHttpUrl } from "@/lib/validations/onboarding";

const extractUrlSchema = z.object({
  websiteUrl: z
    .string()
    .trim()
    .min(8, "Masukkan URL situs perusahaan yang valid.")
    .max(300, "URL maksimal 300 karakter.")
    .refine(
      (value) => isValidHttpUrl(value),
      "URL harus diawali http:// atau https://.",
    ),
});

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "brand:extract-url",
        limit: 6,
        windowMs: 5 * 60 * 1000,
        message:
          "Terlalu banyak permintaan ekstrak situs. Tunggu sebentar sebelum mencoba lagi.",
      },
      guestQuota: {
        action: "url_extract",
        message: "Kuota harian impor URL sesi tamu telah tercapai.",
      },
    });

    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      extractUrlSchema,
      rawBody,
      "Validasi URL situs gagal.",
    );

    const result = await defaultBrandHubService.extractFromUrl(
      brand.id,
      input.websiteUrl,
    );
    return NextResponse.json(result);
  });
}
