import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { deals } from "@/db/schema";
import { getAnalyticsData } from "@/lib/analytics/queries";
import { ApiController } from "@/lib/server/api-handler";
import { NotFoundError } from "@/lib/server/errors";
import { updateDealStatusSchema } from "@/lib/validations/publisher-analytics";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: dealId } = await context.params;
    ApiController.validateUuid(dealId, "ID transaksi tidak valid.");

    const { brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      updateDealStatusSchema,
      rawBody,
      "Status transaksi tidak valid.",
    );

    const updated = await getDbTx()
      .update(deals)
      .set({
        status: input.status,
        updatedAt: new Date(),
      })
      .where(and(eq(deals.id, dealId), eq(deals.brandId, brand.id)))
      .returning({ id: deals.id });

    if (updated.length === 0) {
      throw new NotFoundError("Transaksi tidak ditemukan.");
    }

    const analytics = await getAnalyticsData(brand.id);
    return NextResponse.json({ analytics });
  });
}
