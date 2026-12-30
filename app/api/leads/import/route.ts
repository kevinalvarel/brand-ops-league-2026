import { NextResponse } from "next/server";

import { defaultLeadService } from "@/lib/leads/lead-service";
import { ApiController } from "@/lib/server/api-handler";
import { csvImportSchema } from "@/lib/validations/leads";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      csvImportSchema,
      rawBody,
      "Validasi CSV gagal.",
    );

    const result = await defaultLeadService.importCsv(brand, input.csvText);
    return NextResponse.json(result);
  });
}
