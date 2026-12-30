import { NextResponse } from "next/server";

import { defaultLeadService } from "@/lib/leads/lead-service";
import { getLeadsForBrand } from "@/lib/leads/queries";
import { ApiController } from "@/lib/server/api-handler";
import { createManualLeadSchema } from "@/lib/validations/leads";

export async function GET() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      verifyDbOwnership: false,
    });
    const data = await getLeadsForBrand(brand.id);
    return NextResponse.json({
      brandId: brand.id,
      automationPaused: brand.automationPaused,
      ...data,
    });
  });
}

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      createManualLeadSchema,
      rawBody,
      "Validasi prospek gagal.",
    );

    const lead = await defaultLeadService.createManualLead(brand, input);
    return NextResponse.json({ lead }, { status: 201 });
  });
}
