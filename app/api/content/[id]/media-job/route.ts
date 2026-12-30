import { NextResponse } from "next/server";

import { defaultContentStudioService } from "@/lib/content/studio-service";
import { ApiController } from "@/lib/server/api-handler";
import { mediaJobSchema } from "@/lib/validations/content";

export async function GET(
  request: Request,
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

    const acceptsSse = request.headers
      .get("accept")
      ?.includes("text/event-stream");

    if (acceptsSse) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const send = (eventName: string, payload: unknown) => {
            controller.enqueue(
              encoder.encode(
                `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`,
              ),
            );
          };

          for (let tick = 0; tick < 4; tick++) {
            const progress = await statusResult.resolveState();
            send("status", progress);
            if (
              progress.status === "completed" ||
              progress.status === "failed"
            ) {
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
          controller.close();
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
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

    const result = await defaultContentStudioService.triggerMediaJob(
      brand,
      draftId,
      input.brief,
    );
    return NextResponse.json(result, { status: 201 });
  });
}
