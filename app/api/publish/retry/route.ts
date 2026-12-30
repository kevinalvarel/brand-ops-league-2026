import { NextResponse } from "next/server";

import { defaultPublisherService } from "@/lib/publisher/publisher-service";
import { ApiController } from "@/lib/server/api-handler";
import { retryPublishJobSchema } from "@/lib/validations/publisher-analytics";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      guestQuota: {
        action: "publish",
        message: "Kuota harian publikasi sesi tamu telah tercapai.",
      },
    });

    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      retryPublishJobSchema,
      rawBody,
      "ID job tidak valid.",
    );

    const result = await defaultPublisherService.retryJob(
      brand.id,
      input.jobId,
    );
    return NextResponse.json(result);
  });
}
