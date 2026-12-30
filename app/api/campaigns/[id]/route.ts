import { NextResponse } from "next/server";

import { defaultCampaignService } from "@/lib/campaigns/campaign-service";
import { ApiController } from "@/lib/server/api-handler";
import { campaignActionSchema } from "@/lib/validations/campaigns";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: campaignId } = await context.params;
    ApiController.validateUuid(campaignId, "ID kampanye tidak valid.");

    const { session, brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      campaignActionSchema,
      rawBody,
      "Aksi kampanye tidak valid.",
    );

    const result = await defaultCampaignService.applyAction({
      session,
      brandId: brand.id,
      campaignId,
      input,
    });
    return NextResponse.json(result);
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: campaignId } = await context.params;
    ApiController.validateUuid(campaignId, "ID kampanye tidak valid.");

    const { brand } = await ApiController.requireActiveBrand();
    const result = await defaultCampaignService.deleteCampaign(
      brand.id,
      campaignId,
    );
    return NextResponse.json(result);
  });
}
