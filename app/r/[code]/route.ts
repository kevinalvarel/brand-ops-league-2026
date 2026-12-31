import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { attributionLinks } from "@/db/schema";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  if (!code || code.length > 64) {
    return NextResponse.json(
      { error: "Kode tautan tidak valid." },
      { status: 400 }
    );
  }

  const [link] = await getDb()
    .update(attributionLinks)
    .set({ clicks: sql`${attributionLinks.clicks} + 1` })
    .where(eq(attributionLinks.code, code))
    .returning({ code: attributionLinks.code });

  if (!link) {
    return NextResponse.json(
      { error: "Tautan atribusi tidak ditemukan." },
      { status: 404 }
    );
  }

  // The contact page records which content brought the lead.
  return NextResponse.redirect(
    new URL(`/kontak/${encodeURIComponent(link.code)}`, request.url),
    307
  );
}
