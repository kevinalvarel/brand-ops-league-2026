import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { deals } from "@/db/schema";
import { getAnalyticsData } from "@/lib/analytics/queries";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { updateDealStatusSchema } from "@/lib/validations/publisher-analytics";

const dealIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.json(
      { error: "Brand aktif tidak ditemukan." },
      { status: 404 }
    );
  }

  const { id: dealId } = await context.params;
  if (!dealIdSchema.safeParse(dealId).success) {
    return NextResponse.json(
      { error: "ID transaksi tidak valid." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = updateDealStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Status transaksi tidak valid." },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
    );
  }

  const updated = await getDbTx()
    .update(deals)
    .set({
      status: parsed.data.status,
      updatedAt: new Date(),
    })
    .where(and(eq(deals.id, dealId), eq(deals.brandId, activeBrand.id)))
    .returning({ id: deals.id });

  if (updated.length === 0) {
    return NextResponse.json(
      { error: "Transaksi tidak ditemukan." },
      { status: 404 }
    );
  }

  const analytics = await getAnalyticsData(activeBrand.id);
  return NextResponse.json({ analytics });
}

