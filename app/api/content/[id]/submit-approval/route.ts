import { NextResponse } from "next/server";

import { defaultContentStudioService } from "@/lib/content/studio-service";
import { ApiController } from "@/lib/server/api-handler";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");

    const { brand } = await ApiController.requireActiveBrand();
    const draft = await defaultContentStudioService.submitForApproval(
      brand.id,
      draftId,
    );
    return NextResponse.json({ draft }, { status: 201 });
  });
}
