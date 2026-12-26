import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { executionTraces, oauthTokens } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";

const tokenIdSchema = z.uuid();

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  if (!tokenIdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "ID token tidak valid." }, { status: 400 });
  }

  const activeBrandId = session.activeBrandId;
  const startedAt = Date.now();

  const revoked = await getDbTx().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: oauthTokens.id,
        provider: oauthTokens.provider,
        revokedAt: oauthTokens.revokedAt,
      })
      .from(oauthTokens)
      .where(
        and(eq(oauthTokens.id, id), eq(oauthTokens.brandId, activeBrandId))
      )
      .limit(1);

    if (!existing) {
      return null;
    }

    if (existing.revokedAt) {
      return {
        id: existing.id,
        revokedAt: existing.revokedAt.toISOString(),
        alreadyRevoked: true,
      };
    }

    const now = new Date();
    await tx
      .update(oauthTokens)
      .set({
        revokedAt: now,
        encryptedAccessToken: null,
        encryptedRefreshToken: null,
        updatedAt: now,
      })
      .where(
        and(eq(oauthTokens.id, id), eq(oauthTokens.brandId, activeBrandId))
      );

    await tx.insert(executionTraces).values({
      brandId: activeBrandId,
      runId: `revoke-${randomBytes(4).toString("hex")}`,
      toolName: "revoke_oauth_token",
      inputJson: { tokenId: id, provider: existing.provider },
      outputJson: { revokedAt: now.toISOString() },
      latencyMs: Date.now() - startedAt,
    });

    return {
      id: existing.id,
      revokedAt: now.toISOString(),
      alreadyRevoked: false,
    };
  });

  if (!revoked) {
    return NextResponse.json(
      { error: "Token OAuth tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json(revoked);
}

