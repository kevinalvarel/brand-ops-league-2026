import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { deals, leads } from "@/db/schema";
import { getAnalyticsData } from "@/lib/analytics/queries";
import { ApiController } from "@/lib/server/api-handler";
import { NotFoundError } from "@/lib/server/errors";
import { createDealSchema } from "@/lib/validations/publisher-analytics";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand();
    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      createDealSchema,
      rawBody,
      "Validasi transaksi gagal.",
    );

    const db = getDbTx();
    const [lead] = await db
      .select({
        id: leads.id,
        attributionLinkId: leads.attributionLinkId,
      })
      .from(leads)
      .where(and(eq(leads.id, input.leadId), eq(leads.brandId, brand.id)))
      .limit(1);

    if (!lead) {
      throw new NotFoundError("Prospek tidak ditemukan.");
    }

    await db.insert(deals).values({
      brandId: brand.id,
      leadId: lead.id,
      attributionLinkId: lead.attributionLinkId,
      title: input.title,
      valueAmount: input.valueAmount || null,
      status: input.status,
    });

    const analytics = await getAnalyticsData(brand.id);
    return NextResponse.json({ analytics }, { status: 201 });
  });
}
