import "server-only";

import { and, eq, gt, lte, sql } from "drizzle-orm";
import { after } from "next/server";

import { getDb, type AppDatabase, type AppTransaction } from "@/db";
import { brands, conversations, followUps, messages } from "@/db/schema";
import { defaultGuardrails } from "@/lib/guardrails/policy";
import { deliverMessage } from "@/lib/messaging/delivery";
import { assertMessageClaims } from "@/lib/messaging/message-claims";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/server/errors";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";

const MAX_AHEAD_MS = 90 * 24 * 60 * 60 * 1000;

/** The user writes and schedules it, which is the human approval for `send_message`. */
export async function scheduleFollowUp(params: {
  brandId: string;
  conversation: Pick<
    typeof conversations.$inferSelect,
    "id" | "optOut" | "channel" | "lastInboundAt"
  >;
  body: string;
  sendAt: Date;
  templateName?: string;
  endorseClaims?: boolean;
}): Promise<void> {
  const { brandId, conversation, body, sendAt } = params;
  if (conversation.optOut) {
    throw new ConflictError("Kontak opt-out tidak bisa dijadwalkan follow-up.");
  }
  const delay = sendAt.getTime() - Date.now();
  if (Number.isNaN(delay) || delay <= 0 || delay > MAX_AHEAD_MS) {
    throw new BadRequestError("Pilih waktu di masa depan, paling lama 90 hari.");
  }
  if (conversation.channel !== "whatsapp" && conversation.channel !== "email") {
    throw new BadRequestError("Follow-up hanya untuk email dan WhatsApp.");
  }
  if (conversation.channel === "whatsapp") {
    // The 24 hour window is judged at send time, not at scheduling time.
    const policy = defaultGuardrails.evaluateWhatsappReplyPolicy({
      lastInboundAt: conversation.lastInboundAt,
      templateName: params.templateName,
      now: sendAt,
    });
    if (!policy.allowed) {
      throw new ConflictError(
        "Waktu kirim di luar jendela 24 jam WhatsApp. Isi nama template yang sudah disetujui Meta.",
      );
    }
  }
  await assertMessageClaims(brandId, body, params.endorseClaims);

  await getDb().insert(followUps).values({
    brandId,
    conversationId: conversation.id,
    body,
    sendAt,
    templateName: params.templateName ?? null,
  });
  await defaultExecutionTracer.record({
    brandId,
    runPrefix: "follow",
    toolName: "schedule_follow_up",
    inputJson: { conversationId: conversation.id, sendAt: sendAt.toISOString() },
    outputJson: { status: "scheduled" },
  });
}

export async function cancelFollowUp(
  brandId: string,
  followUpId: string,
): Promise<void> {
  const cancelled = await getDb()
    .update(followUps)
    .set({ status: "cancelled", note: "Dibatalkan pengguna." })
    .where(
      and(
        eq(followUps.id, followUpId),
        eq(followUps.brandId, brandId),
        eq(followUps.status, "scheduled"),
      ),
    )
    .returning({ id: followUps.id });
  if (cancelled.length === 0) {
    throw new NotFoundError("Follow-up tidak ditemukan atau sudah diproses.");
  }
}

export async function cancelScheduledFollowUps(
  executor: AppDatabase | AppTransaction,
  conversationId: string,
  note: string,
): Promise<void> {
  await executor
    .update(followUps)
    .set({ status: "cancelled", note })
    .where(
      and(
        eq(followUps.conversationId, conversationId),
        eq(followUps.status, "scheduled"),
      ),
    );
}

/** For page loads: the daily Vercel cron is coarse, so opening the Inbox also sends what is due. */
export function sendDueFollowUpsAfterResponse(brandId: string): void {
  after(() =>
    runDueFollowUps({ brandId }).catch((error) => {
      console.error("Follow-up run on page load failed:", error);
    }),
  );
}

/** Sends due follow-ups. Crisis Lock holds them; a reply or opt-out cancels them. */
export async function runDueFollowUps(
  options: { brandId?: string } = {},
): Promise<{ sent: number; cancelled: number }> {
  const db = getDb();
  const due = await db
    .select({
      followUp: followUps,
      optOut: conversations.optOut,
    })
    .from(followUps)
    .innerJoin(conversations, eq(followUps.conversationId, conversations.id))
    .innerJoin(brands, eq(followUps.brandId, brands.id))
    .where(
      and(
        eq(followUps.status, "scheduled"),
        lte(followUps.sendAt, sql`now()`),
        eq(brands.automationPaused, false),
        options.brandId ? eq(brands.id, options.brandId) : undefined,
      ),
    )
    .limit(20);

  let sent = 0;
  let cancelled = 0;

  for (const { followUp, optOut } of due) {
    // Claiming first stops two ticks from sending the same follow-up.
    const claimed = await db
      .update(followUps)
      .set({ status: "sending" })
      .where(
        and(eq(followUps.id, followUp.id), eq(followUps.status, "scheduled")),
      )
      .returning({ id: followUps.id });
    if (claimed.length === 0) continue;

    const [reply] = await db
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, followUp.conversationId),
          eq(messages.direction, "inbound"),
          gt(messages.createdAt, followUp.createdAt),
        ),
      )
      .limit(1);

    if (optOut || reply) {
      await db
        .update(followUps)
        .set({
          status: "cancelled",
          note: optOut
            ? "Kontak memilih opt-out."
            : "Pelanggan sudah membalas.",
        })
        .where(eq(followUps.id, followUp.id));
      cancelled += 1;
      continue;
    }

    const [message] = await db
      .insert(messages)
      .values({
        brandId: followUp.brandId,
        conversationId: followUp.conversationId,
        direction: "outbound",
        body: followUp.body,
        templateName: followUp.templateName,
        deliveryStatus: "pending",
        idempotencyKey: `followup:${followUp.id}`,
      })
      .onConflictDoNothing()
      .returning({ id: messages.id });

    if (message) await deliverMessage(message.id);
    const [outcome] = message
      ? await db
          .select({
            status: messages.deliveryStatus,
            error: messages.deliveryError,
          })
          .from(messages)
          .where(eq(messages.id, message.id))
          .limit(1)
      : [];
    const failed = outcome?.status === "failed";

    await db
      .update(followUps)
      .set({
        status: failed ? "failed" : "sent",
        note: failed
          ? outcome.error
          : outcome?.status === "simulated"
            ? "Simulasi: tidak dikirim ke kontak."
            : null,
        messageId: message?.id ?? null,
      })
      .where(eq(followUps.id, followUp.id));
    if (!failed) sent += 1;
  }

  return { sent, cancelled };
}
