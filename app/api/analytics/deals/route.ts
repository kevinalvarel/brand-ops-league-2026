import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { deals, leads } from "@/db/schema";
import { getAnalyticsData } from "@/lib/analytics/queries";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { createDealSchema } from "@/lib/validations/publisher-analytics";

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = createDealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi transaksi gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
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

  const db = getDbTx();
  const [lead] = await db
    .select({
      id: leads.id,
      attributionLinkId: leads.attributionLinkId,
    })
    .from(leads)
    .where(
      and(
        eq(leads.id, parsed.data.leadId),
        eq(leads.brandId, activeBrand.id)
      )
    )
    .limit(1);

  if (!lead) {
    return NextResponse.json(
      { error: "Prospek tidak ditemukan." },
      { status: 404 }
    );
  }

  await db.insert(deals).values({
    brandId: activeBrand.id,
    leadId: lead.id,
    attributionLinkId: lead.attributionLinkId,
    title: parsed.data.title,
    valueAmount: parsed.data.valueAmount || null,
    status: parsed.data.status,
  });

  const analytics = await getAnalyticsData(activeBrand.id);
  return NextResponse.json({ analytics }, { status: 201 });
}

