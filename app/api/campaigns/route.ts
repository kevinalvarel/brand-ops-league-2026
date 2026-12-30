import { NextResponse } from "next/server";

import { defaultCampaignService } from "@/lib/campaigns/campaign-service";
import { getCampaignsData } from "@/lib/campaigns/queries";
import { ApiController } from "@/lib/server/api-handler";
import { campaignBriefSchema } from "@/lib/validations/campaigns";

export async function GET() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      verifyDbOwnership: false,
    });
    const data = await getCampaignsData(brand.id);
    return NextResponse.json({
      brandId: brand.id,
      automationPaused: brand.automationPaused,
      ...data,
    });
  });
}

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      guestQuota: {
        action: "campaign_plan",
        message:
          "Kuota harian pembuatan rencana kampanye sesi tamu telah tercapai.",
      },
    });

    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      campaignBriefSchema,
      rawBody,
      "Validasi instruksi kampanye gagal.",
    );

    const campaign = await defaultCampaignService.createPlan(brand, input);
    return NextResponse.json({ campaign }, { status: 201 });
  });
}
