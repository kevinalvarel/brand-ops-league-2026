import { NextResponse } from "next/server";

import { getContentStudioData } from "@/lib/content/queries";
import { defaultContentStudioService } from "@/lib/content/studio-service";
import { ApiController } from "@/lib/server/api-handler";
import { createDraftSchema } from "@/lib/validations/content";

export async function GET() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      verifyDbOwnership: false,
    });
    const data = await getContentStudioData(brand.id);
    return NextResponse.json({
      brandId: brand.id,
      automationPaused: brand.automationPaused,
      ...data,
    });
  });
}

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      createDraftSchema,
      rawBody,
      "Validasi draf konten gagal.",
    );

    const draft = await defaultContentStudioService.createDraft(brand.id, input);
    return NextResponse.json({ draft }, { status: 201 });
  });
}
