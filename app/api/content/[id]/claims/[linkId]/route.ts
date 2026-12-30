import { NextResponse } from "next/server";

import { defaultContentStudioService } from "@/lib/content/studio-service";
import { ApiController } from "@/lib/server/api-handler";
import { claimActionSchema } from "@/lib/validations/content";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; linkId: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId, linkId } = await context.params;
    ApiController.validateUuid(draftId, "Parameter draf atau klaim tidak valid.");
    ApiController.validateUuid(linkId, "Parameter draf atau klaim tidak valid.");

    const { brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      claimActionSchema,
      rawBody,
      "Aksi verifikasi klaim tidak valid.",
    );

    const draft = await defaultContentStudioService.resolveClaimLink({
      brandId: brand.id,
      draftId,
      linkId,
      action: input.action,
    });
    return NextResponse.json({ draft });
  });
}
