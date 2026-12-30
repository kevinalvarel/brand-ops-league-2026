import { NextResponse } from "next/server";

import { getApprovalsForBrand } from "@/lib/approvals/queries";
import { ApiController } from "@/lib/server/api-handler";

export async function GET() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      verifyDbOwnership: false,
    });
    const approvals = await getApprovalsForBrand(brand.id);
    return NextResponse.json({
      brandId: brand.id,
      automationPaused: brand.automationPaused,
      approvals,
    });
  });
}
