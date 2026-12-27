import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import {
  approvalRequests,
  brandFacts,
  brands,
  conversations,
  executionTraces,
  leads,
  messages,
} from "@/db/schema";
import { classifyInboundWithAgent } from "@/lib/agents/inbox-classifier";
import { getServerEnv } from "@/lib/env";
import {
  evaluateCrisisLock,
  evaluateOptOutLock,
} from "@/lib/guardrails/policy";
import {
  emailWebhookPayloadSchema,
  verifyHmacSha256Signature,
} from "@/lib/webhooks/signature";

export async function POST(request: Request) {
  const { emailWebhookSecret } = getServerEnv();
  if (!emailWebhookSecret) {
    return NextResponse.json(
      { error: "EMAIL_WEBHOOK_SECRET belum dikonfigurasi di server." },
      { status: 503 },
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-webhook-signature");

  if (
    !verifyHmacSha256Signature({
      rawBody,
      headerSignature: signature,
      secret: emailWebhookSecret,
    })
  ) {
    return NextResponse.json(
      { error: "Signature webhook Email tidak valid." },
      { status: 401 },
    );
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Payload JSON webhook tidak valid." },
      { status: 400 },
    );
  }

  const parsed = emailWebhookPayloadSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Format payload webhook Email tidak sesuai.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const db = getDbTx();
  const startedAt = Date.now();
  const now = new Date();
  const inboundIdempotencyKey = `email:${parsed.data.messageId}`;

  const [duplicate] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(eq(messages.idempotencyKey, inboundIdempotencyKey))
    .limit(1);

  if (duplicate) {
    return NextResponse.json({ deduplicated: true, ok: true });
  }

  const [brandRow] = await db
    .select({
      id: brands.id,
      name: brands.name,
      toneOfVoice: brands.toneOfVoice,
      automationPaused: brands.automationPaused,
    })
    .from(brands)
    .where(eq(brands.id, parsed.data.brandId))
    .limit(1);

  if (!brandRow) {
    return NextResponse.json(
      { error: "Brand tujuan tidak ditemukan." },
      { status: 404 },
    );
  }

  const facts = await db
    .select({
      id: brandFacts.id,
      category: brandFacts.category,
      key: brandFacts.key,
      value: brandFacts.value,
      version: brandFacts.version,
    })
    .from(brandFacts)
    .where(eq(brandFacts.brandId, brandRow.id))
    .orderBy(asc(brandFacts.category));

  const classified = await classifyInboundWithAgent({
    messageText: parsed.data.body,
    channel: "email",
    brandName: brandRow.name,
    toneOfVoice: brandRow.toneOfVoice,
    facts,
    presetTier: "auto",
  });

  const outcome = await db.transaction(async (tx) => {
    let [lead] = await tx
      .select({ id: leads.id, companyName: leads.companyName, score: leads.score })
      .from(leads)
      .where(
        and(
          eq(leads.brandId, brandRow.id),
          eq(leads.contactEmail, parsed.data.fromEmail),
        ),
      )
      .limit(1);

    if (!lead) {
      const initialScore = Math.max(
        0,
        Math.min(100, 55 + classified.leadScoreDelta),
      );
      [lead] = await tx
        .insert(leads)
        .values({
          brandId: brandRow.id,
          companyName: parsed.data.senderName ?? parsed.data.fromEmail,
          contactEmail: parsed.data.fromEmail,
          score: initialScore,
          scoreReason: `Masuk dari webhook Email: ${classified.intentSummary}`,
        })
        .returning({
          id: leads.id,
          companyName: leads.companyName,
          score: leads.score,
        });
    } else if (classified.leadScoreDelta !== 0) {
      const nextScore = Math.max(
        0,
        Math.min(100, lead.score + classified.leadScoreDelta),
      );
      await tx
        .update(leads)
        .set({ score: nextScore, updatedAt: now })
        .where(eq(leads.id, lead.id));
    }

    let [conv] = await tx
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.brandId, brandRow.id),
          eq(conversations.leadId, lead.id),
          eq(conversations.channel, "email"),
        ),
      )
      .limit(1);

    if (!conv) {
      [conv] = await tx
        .insert(conversations)
        .values({
          brandId: brandRow.id,
          leadId: lead.id,
          channel: "email",
          optOut: false,
          automationEnabled: true,
          escalatedToHuman: false,
          lastInboundAt: now,
          updatedAt: now,
        })
        .returning();
    } else {
      [conv] = await tx
        .update(conversations)
        .set({ lastInboundAt: now, updatedAt: now })
        .where(eq(conversations.id, conv.id))
        .returning();
    }

    await tx.insert(messages).values({
      brandId: brandRow.id,
      conversationId: conv.id,
      direction: "inbound",
      body: parsed.data.subject
        ? `[${parsed.data.subject}] ${parsed.data.body}`
        : parsed.data.body,
      riskLevel: classified.riskLevel,
      factIds: classified.citedFacts.map((f) => f.id),
      idempotencyKey: inboundIdempotencyKey,
      createdAt: now,
    });

    const crisisOk = evaluateCrisisLock(brandRow.automationPaused).allowed;
    const optOutOk = evaluateOptOutLock(conv.optOut).allowed;
    let actionTaken = "logged_only";

    if (crisisOk && optOutOk && conv.automationEnabled) {
      if (classified.riskLevel === "aman" && classified.draftBody) {
        await tx
          .insert(messages)
          .values({
            brandId: brandRow.id,
            conversationId: conv.id,
            direction: "outbound",
            body: classified.draftBody,
            riskLevel: "aman",
            factIds: classified.citedFacts.map((f) => f.id),
            idempotencyKey: `email-reply:${parsed.data.messageId}`,
            createdAt: new Date(now.getTime() + 1000),
          })
          .onConflictDoNothing();
        actionTaken = "auto_replied";
      } else if (classified.riskLevel === "sensitif" && classified.draftBody) {
        await tx.insert(approvalRequests).values({
          brandId: brandRow.id,
          actionType: "send_message",
          payloadJson: {
            conversationId: conv.id,
            companyName: lead.companyName,
            channel: "email",
            riskLevel: "sensitif",
            body: classified.draftBody,
            factIds: classified.citedFacts.map((f) => f.id),
            summary: `Draf balasan Email untuk ${lead.companyName} menunggu persetujuan.`,
          },
          status: "pending",
        });
        actionTaken = "queued_for_approval";
      } else if (classified.riskLevel === "berisiko") {
        await tx
          .update(conversations)
          .set({
            escalatedToHuman: true,
            automationEnabled: false,
          })
          .where(eq(conversations.id, conv.id));
        actionTaken = "escalated_to_human";
      }
    }

    await tx.insert(executionTraces).values({
      brandId: brandRow.id,
      runId: `email-${randomBytes(4).toString("hex")}`,
      toolName: "webhook_email_inbound",
      inputJson: {
        messageId: parsed.data.messageId,
        fromEmail: parsed.data.fromEmail,
      },
      outputJson: {
        riskLevel: classified.riskLevel,
        actionTaken,
        classifierMode: classified.mode,
        model: classified.model,
      },
      latencyMs: Date.now() - startedAt,
    });

    return { conversationId: conv.id, riskLevel: classified.riskLevel, actionTaken };
  });

  return NextResponse.json({ deduplicated: false, ok: true, ...outcome });
}

