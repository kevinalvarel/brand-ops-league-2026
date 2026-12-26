import { randomBytes } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb, getDbTx } from "@/db";
import { executionTraces, oauthTokens } from "@/db/schema";
import {
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { encryptToken } from "@/lib/crypto";
import { connectOAuthTokenSchema } from "@/lib/validations/brand";

const PROVIDER_SCOPES: Record<string, string[]> = {
  linkedin: ["w_member_social", "r_liteprofile"],
  instagram: ["instagram_basic", "instagram_content_publish"],
  google: ["openid", "email", "profile"],
  whatsapp: ["whatsapp_business_messaging", "whatsapp_business_management"],
  x: ["tweet.read", "tweet.write"],
  email: ["mail.send"],
};

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  if (!session.activeBrandId) {
    return NextResponse.json({ tokens: [] });
  }

  const hasAccess = await verifyBrandOwnershipInDb(
    session,
    session.activeBrandId
  );
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
    );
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

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  if (!session.activeBrandId) {
    return NextResponse.json(
      { error: "Tidak ada brand aktif." },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(
    session,
    session.activeBrandId
  );
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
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

  const parsed = connectOAuthTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi koneksi OAuth gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const brandId = session.activeBrandId;
  const isSimulated = parsed.data.accessToken.length === 0;
  const rawAccess = isSimulated
    ? `synthetic-access-${randomBytes(12).toString("hex")}`
    : parsed.data.accessToken;
  const rawRefresh = parsed.data.refreshToken
    ? parsed.data.refreshToken
    : `synthetic-refresh-${randomBytes(12).toString("hex")}`;

  const scopes = PROVIDER_SCOPES[parsed.data.provider] ?? [];
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
  const startedAt = Date.now();

  const created = await getDbTx().transaction(async (tx) => {
    const [row] = await tx
      .insert(oauthTokens)
      .values({
        brandId,
        provider: isSimulated
          ? `${parsed.data.provider}_demo`
          : parsed.data.provider,
        accountLabel: parsed.data.accountLabel,
        encryptedAccessToken: encryptToken(rawAccess),
        encryptedRefreshToken: encryptToken(rawRefresh),
        scopes,
        expiresAt,
      })
      .returning({
        id: oauthTokens.id,
        provider: oauthTokens.provider,
        accountLabel: oauthTokens.accountLabel,
        scopes: oauthTokens.scopes,
        expiresAt: oauthTokens.expiresAt,
        revokedAt: oauthTokens.revokedAt,
        createdAt: oauthTokens.createdAt,
      });

    await tx.insert(executionTraces).values({
      brandId,
      runId: `oauth-${randomBytes(4).toString("hex")}`,
      toolName: "connect_oauth_token",
      inputJson: {
        provider: row.provider,
        accountLabel: row.accountLabel,
        simulated: isSimulated,
      },
      outputJson: {
        tokenId: row.id,
        encryptedAtRest: true,
      },
      latencyMs: Date.now() - startedAt,
    });

    return row;
  });

  return NextResponse.json(
    {
      token: {
        id: created.id,
        provider: created.provider,
        accountLabel: created.accountLabel,
        scopes: created.scopes,
        expiresAt: created.expiresAt?.toISOString() ?? null,
        revokedAt: created.revokedAt?.toISOString() ?? null,
        createdAt: created.createdAt.toISOString(),
        isEncryptedAtRest: true,
      },
    },
    { status: 201 }
  );
}
