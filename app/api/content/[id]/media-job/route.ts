import { after, NextResponse } from "next/server";

import { defaultContentStudioService } from "@/lib/content/studio-service";
import { ApiController } from "@/lib/server/api-handler";
import { mediaJobSchema } from "@/lib/validations/content";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");

    const { brand } = await ApiController.requireActiveBrand();
    const statusResult = await defaultContentStudioService.getMediaJobStatus(
      brand.id,
      draftId,
    );

    if (!statusResult.hasJob) {
      return NextResponse.json({ job: null });
    }

    const job = await statusResult.resolveState();
    return NextResponse.json({ job });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");

    const { brand } = await ApiController.requireActiveBrand({
      guestQuota: {
        action: "media_job",
        message: "Kuota harian pembuatan media sesi tamu telah tercapai.",
      },
    });

    const rawBody = await ApiController.parseJsonBody(request, {
      allowEmpty: true,
    });
    const input = ApiController.validate(
      mediaJobSchema,
      rawBody,
      "Validasi arahan visual gagal.",
    );

    const { run, ...result } = await defaultContentStudioService.queueMediaJob(
      brand,
      draftId,
      input.brief,
    );
    after(run);
    return NextResponse.json(result, { status: 202 });
  });
}
