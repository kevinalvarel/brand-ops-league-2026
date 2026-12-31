import { NextResponse } from "next/server";

import { createVideo, getVideo } from "@/lib/media/video-service";
import { ApiController } from "@/lib/server/api-handler";
import { videoRequestSchema } from "@/lib/validations/content";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");
    const { brand, session } = await ApiController.requireActiveBrand();
    return NextResponse.json(
      await getVideo({
        brandId: brand.id,
        isGuest: session.isGuest,
        draftId,
      }),
    );
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");
    const { brand, session } = await ApiController.requireActiveBrand({
      guestQuota: {
        action: "media_job",
        message: "Kuota harian pembuatan media sesi tamu telah tercapai.",
      },
    });
    const input = ApiController.validate(
      videoRequestSchema,
      await ApiController.parseJsonBody(request, { allowEmpty: true }),
      "Permintaan video tidak valid.",
    );
    const state = await createVideo({
      ...input,
      brand,
      isGuest: session.isGuest,
      draftId,
    });
    return NextResponse.json(state, { status: 202 });
  });
}
