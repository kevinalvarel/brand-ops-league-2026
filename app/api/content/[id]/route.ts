import { NextResponse } from "next/server";

import { defaultContentStudioService } from "@/lib/content/studio-service";
import { ApiController } from "@/lib/server/api-handler";
import { updateDraftSchema } from "@/lib/validations/content";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");

    const { brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      updateDraftSchema,
      rawBody,
      "Validasi pembaruan draf gagal.",
    );

    const draft = await defaultContentStudioService.updateDraft(
      brand.id,
      draftId,
      input,
    );
    return NextResponse.json({ draft });
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");

    const { brand } = await ApiController.requireActiveBrand();
    const result = await defaultContentStudioService.deleteDraft(
      brand.id,
      draftId,
    );
    return NextResponse.json(result);
  });
}
