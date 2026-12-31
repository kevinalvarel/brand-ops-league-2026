import "server-only";

import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";

import { getDb } from "@/db";
import {
  brands,
  conversations,
  leads,
  messages,
  oauthTokens,
} from "@/db/schema";
import { defaultTokenCipher } from "@/lib/crypto";
import { ConflictError } from "@/lib/server/errors";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";
import { computeWhatsappWindow } from "@/lib/validations/inbox";
import { sendEmail, sendWhatsapp, type SendResult } from "./providers";

type MessagingChannel = "whatsapp" | "email";

export async function getMessagingCredential(
  brandId: string,
  channel: MessagingChannel,
) {
  const [row] = await getDb()
    .select({
      id: oauthTokens.id,
      externalId: oauthTokens.externalId,
      encryptedAccessToken: oauthTokens.encryptedAccessToken,
    })
    .from(oauthTokens)
    .where(
      and(
        eq(oauthTokens.brandId, brandId),
        eq(oauthTokens.provider, channel),
        isNull(oauthTokens.revokedAt),
        isNotNull(oauthTokens.externalId),
      ),
    )
    .orderBy(desc(oauthTokens.createdAt))
    .limit(1);

  if (!row?.externalId || !row.encryptedAccessToken) return null;
  return {
    id: row.id,
    externalId: row.externalId,
    token: defaultTokenCipher.decrypt(row.encryptedAccessToken),
  };
}

/**
 * Sends one `pending` outbound message. Call it after the inserting transaction commits.
 * Guest brands and brands without credentials are recorded as `simulated`.
 */
export async function deliverMessage(messageId: string): Promise<void> {
  const db = getDb();
  const [row] = await db
    .select({
      message: messages,
      channel: conversations.channel,
      optOut: conversations.optOut,
      lastInboundAt: conversations.lastInboundAt,
      email: leads.contactEmail,
      phone: leads.contactPhone,
      brandName: brands.name,
      guestSessionId: brands.guestSessionId,
    })
    .from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .leftJoin(leads, eq(conversations.leadId, leads.id))
    .innerJoin(brands, eq(messages.brandId, brands.id))
    .where(eq(messages.id, messageId))
    .limit(1);

  if (!row || row.message.deliveryStatus !== "pending") return;

  const startedAt = Date.now();
  const { message } = row;
  const channel = row.channel === "whatsapp" ? "whatsapp" : "email";
  const credential = row.guestSessionId
    ? null
    : await getMessagingCredential(message.brandId, channel);

  let status: "sent" | "simulated" | "failed" = "simulated";
  let result: SendResult = { ok: true };

  if (credential) {
    const to = channel === "whatsapp" ? row.phone : row.email;
    if (row.optOut) {
      result = { ok: false, error: "Kontak memilih opt-out." };
    } else if (!to) {
      result = {
        ok: false,
        error:
          channel === "whatsapp"
            ? "Prospek belum punya nomor WhatsApp."
            : "Prospek belum punya alamat email.",
      };
    } else if (channel === "whatsapp") {
      result =
        !message.templateName &&
        !computeWhatsappWindow(row.lastInboundAt).active
          ? {
              ok: false,
              error:
                "Di luar jendela 24 jam WhatsApp. Kirim ulang memakai template yang disetujui.",
            }
          : await sendWhatsapp({
              phoneNumberId: credential.externalId,
              accessToken: credential.token,
              to,
              body: message.body,
              templateName: message.templateName,
            });
    } else {
      result = await sendEmail({
        apiKey: credential.token,
        from: credential.externalId,
        to,
        subject: message.subject ?? `Pesan dari ${row.brandName}`,
        text: message.body,
        idempotencyKey: message.id,
      });
    }
    status = result.ok ? "sent" : "failed";
  }

  await db
    .update(messages)
    .set({
      deliveryStatus: status,
      deliveryError: result.error ?? null,
      externalId: result.externalId ?? null,
    })
    .where(eq(messages.id, message.id));

  await defaultExecutionTracer.record({
    brandId: message.brandId,
    runPrefix: "send",
    toolName: "send_message",
    inputJson: { messageId: message.id, channel },
    outputJson: { deliveryStatus: status, error: result.error ?? null },
    startedAtMs: startedAt,
  });
}

export async function retryDelivery(
  brandId: string,
  messageId: string,
): Promise<void> {
  // The status filter makes the claim atomic, so a double click sends once.
  const claimed = await getDb()
    .update(messages)
    .set({ deliveryStatus: "pending", deliveryError: null })
    .where(
      and(
        eq(messages.id, messageId),
        eq(messages.brandId, brandId),
        eq(messages.deliveryStatus, "failed"),
      ),
    )
    .returning({ id: messages.id });

  if (claimed.length === 0) {
    throw new ConflictError("Hanya pesan yang gagal yang bisa dikirim ulang.");
  }
  await deliverMessage(messageId);
}
