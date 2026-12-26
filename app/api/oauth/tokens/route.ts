import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { oauthTokens } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  if (!session.activeBrandId) {
    return NextResponse.json({ tokens: [] });
  }

  const rows = await getDb()
    .select({
      id: oauthTokens.id,
      provider: oauthTokens.provider,
      accountLabel: oauthTokens.accountLabel,
      scopes: oauthTokens.scopes,
      expiresAt: oauthTokens.expiresAt,
      revokedAt: oauthTokens.revokedAt,
      createdAt: oauthTokens.createdAt,
      encryptedAccessToken: oauthTokens.encryptedAccessToken,
    })
    .from(oauthTokens)
    .where(eq(oauthTokens.brandId, session.activeBrandId))
    .orderBy(desc(oauthTokens.createdAt));

  // Never expose raw or encrypted tokens to the browser client.
  const tokens = rows.map((row) => ({
    id: row.id,
    provider: row.provider,
    accountLabel: row.accountLabel,
    scopes: row.scopes,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    isEncryptedAtRest: Boolean(row.encryptedAccessToken?.startsWith("v1:")),
  }));

  return NextResponse.json({ tokens });
}

