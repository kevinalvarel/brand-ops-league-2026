import { NextResponse } from "next/server";

import { defaultBrandHubService } from "@/lib/brand-hub/brand-service";
import { ApiController } from "@/lib/server/api-handler";
import { createBrandFactSchema } from "@/lib/validations/brand";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID brand tidak valid.");
    await ApiController.requireBrandAccess(id, "Brand tidak ditemukan.");

    const facts = await defaultBrandHubService.listFacts(id);
    return NextResponse.json({ facts });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID brand tidak valid.");
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      createBrandFactSchema,
      rawBody,
      "Validasi fakta gagal.",
    );
    await ApiController.requireBrandAccess(id);

    const fact = await defaultBrandHubService.createFact(id, input);
    return NextResponse.json({ fact }, { status: 201 });
  });
}
