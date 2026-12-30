import { NextResponse } from "next/server";

import { defaultInboxService } from "@/lib/inbox/inbox-service";
import { ApiController } from "@/lib/server/api-handler";
import { inboxDecisionSchema } from "@/lib/validations/inbox";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: conversationId } = await context.params;
    ApiController.validateUuid(conversationId, "ID percakapan tidak valid.");

    const { session, brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      inboxDecisionSchema,
      rawBody,
      "Validasi aksi inbox gagal.",
    );

    const thread = await defaultInboxService.applyDecision({
      session,
      brandId: brand.id,
      conversationId,
      input,
    });
    return NextResponse.json({ thread });
  });
}
