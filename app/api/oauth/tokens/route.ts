import { randomBytes } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb, getDbTx } from "@/db";
import { oauthTokens } from "@/db/schema";
import { verifyBrandOwnershipInDb } from "@/lib/auth/session";
import { defaultTokenCipher } from "@/lib/crypto";
import { ApiController } from "@/lib/server/api-handler";
import { BadRequestError, ForbiddenError } from "@/lib/server/errors";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";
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
  return ApiController.handle(async () => {
    const session = await ApiController.requireSession();
    if (!session.activeBrandId) {
      return NextResponse.json({ tokens: [] });
    }

    const hasAccess = await verifyBrandOwnershipInDb(
      session,
      session.activeBrandId,
    );
    if (!hasAccess) {
      throw new ForbiddenError("Brand tidak dapat diakses.");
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
  });
}

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const session = await ApiController.requireSession();
    if (!session.activeBrandId) {
      throw new BadRequestError("Tidak ada brand aktif.");
    }

    const hasAccess = await verifyBrandOwnershipInDb(
      session,
      session.activeBrandId,
    );
    if (!hasAccess) {
      throw new ForbiddenError("Brand tidak dapat diakses.");
    }

    const rawBody = await ApiController.parseJsonBody(request);
    const input = ApiController.validate(
      connectOAuthTokenSchema,
      rawBody,
      "Validasi koneksi OAuth gagal.",
    );

    const brandId = session.activeBrandId;
    const isSimulated = input.accessToken.length === 0;
    const rawAccess = isSimulated
      ? `synthetic-access-${randomBytes(12).toString("hex")}`
      : input.accessToken;
    const rawRefresh = input.refreshToken
      ? input.refreshToken
      : `synthetic-refresh-${randomBytes(12).toString("hex")}`;

    const scopes = PROVIDER_SCOPES[input.provider] ?? [];
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
    const startedAt = Date.now();

    const created = await getDbTx().transaction(async (tx) => {
      const [row] = await tx
        .insert(oauthTokens)
        .values({
          brandId,
          provider: isSimulated ? `${input.provider}_demo` : input.provider,
          accountLabel: input.accountLabel,
          encryptedAccessToken: defaultTokenCipher.encrypt(rawAccess),
          encryptedRefreshToken: defaultTokenCipher.encrypt(rawRefresh),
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

      await defaultExecutionTracer.record(
        {
          brandId,
          runPrefix: "oauth",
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
          startedAtMs: startedAt,
        },
        tx,
      );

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
      { status: 201 },
    );
  });
}
