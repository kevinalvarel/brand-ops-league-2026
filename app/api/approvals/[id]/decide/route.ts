import { NextResponse } from "next/server";

import { defaultApprovalService } from "@/lib/approvals/approval-service";
import { ApiController } from "@/lib/server/api-handler";
import { approvalDecisionSchema } from "@/lib/validations/approvals";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: approvalId } = await context.params;
    ApiController.validateUuid(approvalId, "ID persetujuan tidak valid.");

    const { session, brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      approvalDecisionSchema,
      rawBody,
      "Validasi keputusan persetujuan gagal.",
    );

    const result = await defaultApprovalService.decide({
      session,
      brandId: brand.id,
      approvalId,
      input,
    });
    return NextResponse.json(result);
  });
}
