import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { oauthTokens } from "@/db/schema";
import { defaultTokenCipher } from "@/lib/crypto";
import { getMessagingCredential } from "@/lib/messaging/delivery";
import { ApiController } from "@/lib/server/api-handler";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";
import { messagingCredentialSchema } from "@/lib/validations/messaging";

async function readStatus(brandId: string) {
  const [whatsapp, email] = await Promise.all([
    getMessagingCredential(brandId, "whatsapp"),
    getMessagingCredential(brandId, "email"),
  ]);
  // Only the public identifier leaves the server, never the token.
  const view = (credential: typeof whatsapp) =>
    credential
      ? { tokenId: credential.id, externalId: credential.externalId }
      : null;
  return { whatsapp: view(whatsapp), email: view(email) };
}

export async function GET() {
  return ApiController.handle(async () => {
    const { session, brand } = await ApiController.requireActiveBrand();
    return NextResponse.json({
      ...(await readStatus(brand.id)),
      guest: session.isGuest,
    });
  });
}

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const { session, brand } = await ApiController.requireActiveBrand();
    const input = ApiController.validate(
      messagingCredentialSchema,
      await ApiController.parseJsonBody(request),
      "Validasi kanal pesan gagal.",
    );

    await getDbTx().transaction(async (tx) => {
      await tx
        .update(oauthTokens)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(oauthTokens.brandId, brand.id),
            eq(oauthTokens.provider, input.channel),
            isNull(oauthTokens.revokedAt),
          ),
        );
      await tx.insert(oauthTokens).values({
        brandId: brand.id,
        provider: input.channel,
        accountLabel:
          input.channel === "whatsapp"
            ? "WhatsApp Cloud API"
            : "Email (Resend)",
        externalId: input.externalId,
        encryptedAccessToken: defaultTokenCipher.encrypt(input.accessToken),
        scopes: ["mail.send"].filter(() => input.channel === "email"),
      });
      await defaultExecutionTracer.record(
        {
          brandId: brand.id,
          runPrefix: "oauth",
          toolName: "connect_oauth_token",
          inputJson: { provider: input.channel },
          outputJson: { encryptedAtRest: true },
        },
        tx,
      );
    });

    return NextResponse.json(
      { ...(await readStatus(brand.id)), guest: session.isGuest },
      { status: 201 },
    );
  });
}
