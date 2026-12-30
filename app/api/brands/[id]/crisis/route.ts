import { NextResponse } from "next/server";

import { defaultBrandHubService } from "@/lib/brand-hub/brand-service";
import { ApiController } from "@/lib/server/api-handler";
import { crisisToggleSchema } from "@/lib/validations/brand";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID brand tidak valid.");
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      crisisToggleSchema,
      rawBody,
      "Payload Tombol Krisis tidak valid.",
    );
    const session = await ApiController.requireBrandAccess(id);

    const updated = await defaultBrandHubService.toggleCrisis(
      session,
      id,
      input,
    );
    return NextResponse.json(updated);
  });
}
