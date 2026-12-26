import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import {
  approvalRequests,
  brands,
  conversations,
  executionTraces,
  messages,
} from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getInboxThreadsForBrand } from "@/lib/inbox/queries";
import { evaluateWhatsappReplyPolicy } from "@/lib/guardrails/policy";
import {
  computeWhatsappWindow,
  inboxDecisionSchema,
} from "@/lib/validations/inbox";

const conversationIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.json(
      { error: "Brand aktif tidak ditemukan." },
      { status: 404 }
    );
  }

  const { id: conversationId } = await context.params;
  if (!conversationIdSchema.safeParse(conversationId).success) {
    return NextResponse.json(
      { error: "ID percakapan tidak valid." },
      { status: 400 }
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

  const parsed = inboxDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi aksi inbox gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
    );
  }

  const db = getDbTx();
  const [brandRow] = await db
    .select({
      id: brands.id,
      automationPaused: brands.automationPaused,
    })
    .from(brands)
    .where(eq(brands.id, activeBrand.id))
    .limit(1);

  const [conversation] = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.id, conversationId),
        eq(conversations.brandId, activeBrand.id)
      )
    )
    .limit(1);

  if (!brandRow || !conversation) {
    return NextResponse.json(
      { error: "Percakapan tidak ditemukan." },
      { status: 404 }
    );
  }

  const input = parsed.data;
  const startedAt = Date.now();
  const now = new Date();

  if (
    (input.action === "approve_and_send" ||
      input.action === "send_manual_reply") &&
    conversation.optOut
  ) {
    return NextResponse.json(
      {
        error:
          "Kontak ini berstatus opt-out dan tidak diperbolehkan menerima balasan.",
      },
      { status: 409 }
    );
  }

  if (input.action === "approve_and_send" && brandRow.automationPaused) {
    return NextResponse.json(
      {
        error:
          "Tombol Krisis aktif. Nonaktifkan Tombol Krisis di header sebelum mengirim balasan AI.",
      },
      { status: 409 }
    );
  }

  if (input.action === "approve_and_send") {
    const [approval] = await db
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.id, input.approvalId!),
          eq(approvalRequests.brandId, activeBrand.id)
        )
      )
      .limit(1);

    if (
      !approval ||
      approval.actionType !== "send_message" ||
      approval.status !== "pending"
    ) {
      return NextResponse.json(
        { error: "Draf persetujuan tidak ditemukan atau sudah diproses." },
        { status: 404 }
      );
    }

    const payload = approval.payloadJson as {
      conversationId?: string;
      body?: string;
      riskLevel?: "aman" | "sensitif" | "berisiko";
      factIds?: string[];
    };

    if (payload.conversationId !== conversation.id) {
      return NextResponse.json(
        { error: "Draf persetujuan tidak cocok dengan percakapan ini." },
        { status: 400 }
      );
    }

    const finalBody = (input.body ?? payload.body ?? "").trim();
    if (finalBody.length < 2) {
      return NextResponse.json(
        { error: "Isi balasan tidak boleh kosong." },
        { status: 400 }
      );
    }

    const waWindow =
      conversation.channel === "whatsapp"
        ? computeWhatsappWindow(conversation.lastInboundAt, now)
        : { active: true, remainingHours: 24 };

    if (conversation.channel === "whatsapp") {
      const waPolicy = evaluateWhatsappReplyPolicy({
        lastInboundAt: conversation.lastInboundAt,
        templateName: input.templateName,
        now,
      });
      if (!waPolicy.allowed) {
        return NextResponse.json(
          { error: waPolicy.reason },
          { status: 409 },
        );
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .update(approvalRequests)
        .set({
          status: "approved",
          reviewedBy: session.user?.id ?? null,
          reviewedAt: now,
          payloadJson: {
            ...payload,
            body: finalBody,
            whatsappWindowActive: waWindow.active,
          },
        })
        .where(eq(approvalRequests.id, approval.id));

      await tx
        .insert(messages)
        .values({
          brandId: activeBrand.id,
          conversationId: conversation.id,
          direction: "outbound",
          body: finalBody,
          riskLevel: payload.riskLevel ?? "sensitif",
          factIds: Array.isArray(payload.factIds) ? payload.factIds : [],
          idempotencyKey: `approval:${approval.id}`,
          createdAt: now,
        })
        .onConflictDoNothing();

      await tx
        .update(conversations)
        .set({ updatedAt: now })
        .where(eq(conversations.id, conversation.id));

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `inbox-${randomBytes(4).toString("hex")}`,
        toolName: "send_message",
        approvalId: approval.id,
        inputJson: {
          conversationId: conversation.id,
          channel: conversation.channel,
          whatsappWindowActive: waWindow.active,
        },
        outputJson: {
          sent: true,
          riskLevel: payload.riskLevel ?? "sensitif",
        },
        latencyMs: Date.now() - startedAt,
      });
    });
  } else if (input.action === "edit_draft") {
    const [approval] = await db
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.id, input.approvalId!),
          eq(approvalRequests.brandId, activeBrand.id)
        )
      )
      .limit(1);

    if (
      !approval ||
      approval.actionType !== "send_message" ||
      approval.status !== "pending"
    ) {
      return NextResponse.json(
        { error: "Draf persetujuan tidak ditemukan." },
        { status: 404 }
      );
    }

    const payload = approval.payloadJson as Record<string, unknown>;
    await db.transaction(async (tx) => {
      await tx
        .update(approvalRequests)
        .set({
          payloadJson: {
            ...payload,
            body: input.body!,
          },
        })
        .where(eq(approvalRequests.id, approval.id));

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `inbox-${randomBytes(4).toString("hex")}`,
        toolName: "edit_inbox_draft",
        approvalId: approval.id,
        inputJson: { conversationId: conversation.id },
        outputJson: { edited: true },
        latencyMs: Date.now() - startedAt,
      });
    });
  } else if (input.action === "escalate") {
    await db.transaction(async (tx) => {
      await tx
        .update(conversations)
        .set({
          escalatedToHuman: true,
          automationEnabled: false,
          updatedAt: now,
        })
        .where(eq(conversations.id, conversation.id));

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `inbox-${randomBytes(4).toString("hex")}`,
        toolName: "escalate_conversation",
        inputJson: { conversationId: conversation.id },
        outputJson: { escalatedToHuman: true, automationEnabled: false },
        latencyMs: Date.now() - startedAt,
      });
    });
  } else if (input.action === "toggle_opt_out") {
    const nextOptOut = input.optOut ?? !conversation.optOut;
    await db.transaction(async (tx) => {
      await tx
        .update(conversations)
        .set({
          optOut: nextOptOut,
          automationEnabled: nextOptOut
            ? false
            : conversation.automationEnabled,
          updatedAt: now,
        })
        .where(eq(conversations.id, conversation.id));

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `inbox-${randomBytes(4).toString("hex")}`,
        toolName: "toggle_opt_out",
        inputJson: { conversationId: conversation.id, optOut: nextOptOut },
        outputJson: { optOut: nextOptOut },
        latencyMs: Date.now() - startedAt,
      });
    });
  } else if (input.action === "toggle_automation") {
    const nextAutomation =
      input.automationEnabled ?? !conversation.automationEnabled;
    if (nextAutomation && conversation.optOut) {
      return NextResponse.json(
        { error: "Tidak dapat mengaktifkan otomatisasi saat kontak opt-out." },
        { status: 409 }
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .update(conversations)
        .set({
          automationEnabled: nextAutomation,
          escalatedToHuman: nextAutomation
            ? false
            : conversation.escalatedToHuman,
          updatedAt: now,
        })
        .where(eq(conversations.id, conversation.id));

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `inbox-${randomBytes(4).toString("hex")}`,
        toolName: "toggle_thread_automation",
        inputJson: {
          conversationId: conversation.id,
          automationEnabled: nextAutomation,
        },
        outputJson: { automationEnabled: nextAutomation },
        latencyMs: Date.now() - startedAt,
      });
    });
  } else if (input.action === "send_manual_reply") {
    if (conversation.channel === "whatsapp") {
      const waPolicy = evaluateWhatsappReplyPolicy({
        lastInboundAt: conversation.lastInboundAt,
        templateName: input.templateName,
        now,
      });
      if (!waPolicy.allowed) {
        return NextResponse.json(
          { error: waPolicy.reason },
          { status: 409 },
        );
      }
    }

    await db.transaction(async (tx) => {
      await tx.insert(messages).values({
        brandId: activeBrand.id,
        conversationId: conversation.id,
        direction: "outbound",
        body: input.body!,
        riskLevel: null,
        factIds: [],
        idempotencyKey: `manual:${conversation.id}:${randomBytes(6).toString("hex")}`,
        createdAt: now,
      });

      await tx
        .update(conversations)
        .set({ updatedAt: now })
        .where(eq(conversations.id, conversation.id));

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `inbox-${randomBytes(4).toString("hex")}`,
        toolName: "send_manual_message",
        inputJson: {
          conversationId: conversation.id,
          channel: conversation.channel,
        },
        outputJson: { sent: true },
        latencyMs: Date.now() - startedAt,
      });
    });
  }

  const threads = await getInboxThreadsForBrand(activeBrand.id);
  const updatedThread = threads.find((t) => t.id === conversation.id) ?? null;

  return NextResponse.json({ thread: updatedThread });
}

