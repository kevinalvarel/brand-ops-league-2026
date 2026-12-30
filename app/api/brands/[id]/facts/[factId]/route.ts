import { NextResponse } from "next/server";

import { defaultBrandHubService } from "@/lib/brand-hub/brand-service";
import { ApiController } from "@/lib/server/api-handler";
import { updateBrandFactSchema } from "@/lib/validations/brand";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; factId: string }> },
) {
  return ApiController.handle(async () => {
    const { id, factId } = await context.params;
    ApiController.validateUuid(id, "Parameter brand atau fakta tidak valid.");
    ApiController.validateUuid(
      factId,
      "Parameter brand atau fakta tidak valid.",
    );

    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      updateBrandFactSchema,
      rawBody,
      "Validasi fakta gagal.",
    );
    await ApiController.requireBrandAccess(id);

    const result = await defaultBrandHubService.updateFact(id, factId, input);
    return NextResponse.json(result);
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; factId: string }> },
) {
  return ApiController.handle(async () => {
    const { id, factId } = await context.params;
    ApiController.validateUuid(id, "Parameter brand atau fakta tidak valid.");
    ApiController.validateUuid(
      factId,
      "Parameter brand atau fakta tidak valid.",
    );
    await ApiController.requireBrandAccess(id);

    const result = await defaultBrandHubService.deleteFact(id, factId);
    return NextResponse.json(result);
  });
}
