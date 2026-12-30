import { NextResponse } from "next/server";

import { getInboxThreadsForBrand } from "@/lib/inbox/queries";
import { ApiController } from "@/lib/server/api-handler";

export async function GET() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      verifyDbOwnership: false,
    });
    const threads = await getInboxThreadsForBrand(brand.id);
    return NextResponse.json({
      brandId: brand.id,
      automationPaused: brand.automationPaused,
      threads,
    });
  });
}
