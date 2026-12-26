import { NextResponse } from "next/server";

import { getActiveBrand, getCurrentSession } from "@/lib/auth/session";
import { getApprovalsForBrand } from "@/lib/approvals/queries";

export async function GET() {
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

  const approvals = await getApprovalsForBrand(activeBrand.id);
  return NextResponse.json({
    brandId: activeBrand.id,
    automationPaused: activeBrand.automationPaused,
    approvals,
  });
}

