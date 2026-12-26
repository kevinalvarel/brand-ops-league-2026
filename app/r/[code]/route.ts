import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { attributionLinks } from "@/db/schema";
import { isValidHttpUrl } from "@/lib/validations/onboarding";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  if (!code || code.length > 64) {
    return NextResponse.json(
      { error: "Kode tautan tidak valid." },
      { status: 400 }
    );
  }

  const db = getDb();
  const [link] = await db
    .select({
      id: attributionLinks.id,
      targetUrl: attributionLinks.targetUrl,
    })
    .from(attributionLinks)
    .where(eq(attributionLinks.code, code))
    .limit(1);

  if (!link) {
    return NextResponse.json(
      { error: "Tautan atribusi tidak ditemukan." },
      { status: 404 }
    );
  }

  if (!isValidHttpUrl(link.targetUrl)) {
    return NextResponse.json(
      { error: "URL tujuan tidak aman." },
      { status: 400 }
    );
  }

  await db
    .update(attributionLinks)
    .set({
      clicks: sql`${attributionLinks.clicks} + 1`,
    })
    .where(eq(attributionLinks.id, link.id));

  return NextResponse.redirect(link.targetUrl, 307);
}

