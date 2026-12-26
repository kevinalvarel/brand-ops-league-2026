import { NextResponse } from "next/server";

import {
  getCurrentSession,
  setActiveBrand,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { switchBrandSchema } from "@/lib/validations/auth";

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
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

  const parsed = switchBrandSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "ID brand tidak valid." },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, parsed.data.brandId);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak ditemukan atau tidak dapat diakses." },
      { status: 404 }
    );
  }

  await setActiveBrand(session.sessionId, parsed.data.brandId);

  return NextResponse.json({ activeBrandId: parsed.data.brandId });
}

