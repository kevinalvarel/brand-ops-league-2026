import { NextResponse } from "next/server";

import { defaultLeadService } from "@/lib/leads/lead-service";
import { ApiController } from "@/lib/server/api-handler";
import { leadOutreachRequestSchema } from "@/lib/validations/leads";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: leadId } = await context.params;
    ApiController.validateUuid(leadId, "ID prospek tidak valid.");

    const { session, brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      leadOutreachRequestSchema,
      rawBody,
      "Validasi draf outreach gagal.",
    );

    const lead = await defaultLeadService.handleOutreach({
      session,
      brandId: brand.id,
      leadId,
      input,
    });
    return NextResponse.json({ lead });
  });
}
