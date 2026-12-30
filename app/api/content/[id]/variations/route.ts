import { NextResponse } from "next/server";
import { z } from "zod";

import { defaultContentStudioService } from "@/lib/content/studio-service";
import { ApiController } from "@/lib/server/api-handler";

const variationsBodySchema = z.object({
  angle: z.string().trim().max(200).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");

    const { brand } = await ApiController.requireActiveBrand({
      guestQuota: {
        action: "ai_agent",
        message:
          "Kuota harian pembuatan variasi caption sesi tamu telah tercapai.",
      },
    });

    const rawBody = await ApiController.parseJsonBody(request, {
      allowEmpty: true,
    });
    const input = ApiController.validate(
      variationsBodySchema,
      rawBody,
      "Arahan variasi tidak valid.",
    );

    const result = await defaultContentStudioService.generateVariations(
      brand,
      draftId,
      input.angle,
    );
    return NextResponse.json(result);
  });
}
