import { NextResponse } from "next/server";

import { defaultBrandHubService } from "@/lib/brand-hub/brand-service";
import { ApiController } from "@/lib/server/api-handler";
import { onboardingSchema } from "@/lib/validations/onboarding";

export async function GET() {
  return ApiController.handle(async () => {
    const { session, brand } = await ApiController.requireActiveBrand({
      verifyDbOwnership: false,
    });
    const facts = await defaultBrandHubService.getOnboardingState(brand.id);
    return NextResponse.json({
      isGuest: session.isGuest,
      brand,
      facts,
    });
  });
}

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { session, brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      onboardingSchema,
      rawBody,
      "Validasi data perusahaan gagal.",
    );

    const result = await defaultBrandHubService.completeOnboarding({
      session,
      brand,
      input,
    });
    return NextResponse.json(result);
  });
}
