import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { oauthTokens } from "@/db/schema";
import { verifyBrandOwnershipInDb } from "@/lib/auth/session";
import { ApiController } from "@/lib/server/api-handler";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/server/errors";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const session = await ApiController.requireSession();
    if (!session.activeBrandId) {
      throw new BadRequestError("Tidak ada brand aktif.");
    }

    const { id } = await context.params;
    ApiController.validateUuid(id, "ID token tidak valid.");

    const activeBrandId = session.activeBrandId;
    const hasAccess = await verifyBrandOwnershipInDb(session, activeBrandId);
    if (!hasAccess) {
      throw new ForbiddenError("Brand tidak dapat diakses.");
    }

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
          and(eq(oauthTokens.id, id), eq(oauthTokens.brandId, activeBrandId)),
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
          and(eq(oauthTokens.id, id), eq(oauthTokens.brandId, activeBrandId)),
        );

      await defaultExecutionTracer.record(
        {
          brandId: activeBrandId,
          runPrefix: "revoke",
          toolName: "revoke_oauth_token",
          inputJson: { tokenId: id, provider: existing.provider },
          outputJson: { revokedAt: now.toISOString() },
          startedAtMs: startedAt,
        },
        tx,
      );

      return {
        id: existing.id,
        revokedAt: now.toISOString(),
        alreadyRevoked: false,
      };
    });

    if (!revoked) {
      throw new NotFoundError("Token OAuth tidak ditemukan.");
    }

    return NextResponse.json(revoked);
  });
}
