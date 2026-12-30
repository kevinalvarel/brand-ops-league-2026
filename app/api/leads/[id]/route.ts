import { NextResponse } from "next/server";

import { defaultLeadService } from "@/lib/leads/lead-service";
import { ApiController } from "@/lib/server/api-handler";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: leadId } = await context.params;
    ApiController.validateUuid(leadId, "ID prospek tidak valid.");

    const { brand } = await ApiController.requireActiveBrand();
    const result = await defaultLeadService.deleteLead(brand.id, leadId);
    return NextResponse.json(result);
  });
}
