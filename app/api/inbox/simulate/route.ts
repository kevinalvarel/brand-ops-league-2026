import { NextResponse } from "next/server";

import { defaultInboxService } from "@/lib/inbox/inbox-service";
import { ApiController } from "@/lib/server/api-handler";
import { simulateInboundSchema } from "@/lib/validations/inbox";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      simulateInboundSchema,
      rawBody,
      "Validasi simulasi pesan masuk gagal.",
    );

    const thread = await defaultInboxService.simulateInbound(brand, input);
    return NextResponse.json({ thread }, { status: 201 });
  });
}
