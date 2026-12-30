import { NextResponse } from "next/server";

import { defaultBrandHubService } from "@/lib/brand-hub/brand-service";
import { ApiController } from "@/lib/server/api-handler";
import { brandProfileUpdateSchema } from "@/lib/validations/brand";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID brand tidak valid.");
    await ApiController.requireBrandAccess(id, "Brand tidak ditemukan.");

    const brand = await defaultBrandHubService.getBrand(id);
    return NextResponse.json({ brand });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID brand tidak valid.");
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      brandProfileUpdateSchema,
      rawBody,
      "Validasi profil brand gagal.",
    );
    await ApiController.requireBrandAccess(id);

    const brand = await defaultBrandHubService.updateBrandProfile(id, input);
    return NextResponse.json({ brand });
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID brand tidak valid.");
    const session = await ApiController.requireBrandAccess(id);

    const result = await defaultBrandHubService.deleteBrandCascade(session, id);
    return NextResponse.json(result);
  });
}
