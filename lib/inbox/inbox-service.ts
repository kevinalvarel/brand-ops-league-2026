import "server-only";

import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";

import { getDbTx, type AppDatabase } from "@/db";
import {
  approvalRequests,
  brandFacts,
  brands,
  conversations,
  leads,
  messages,
} from "@/db/schema";
import {
  defaultInboxClassifierAgent,
  type InboxClassifierAgent,
} from "@/lib/agents/inbox-classifier";
import { findAttributionCode, linkLeadToAttribution } from "@/lib/attribution";
import {
  cancelFollowUp,
  cancelScheduledFollowUps,
  scheduleFollowUp,
} from "@/lib/follow-ups/follow-up-service";
import type { AccessibleBrand, SessionContext } from "@/lib/auth/types";
import { defaultGuardrails, type GuardrailEngine } from "@/lib/guardrails/policy";
import { getInboxThreadById, type InboxThreadItem } from "@/lib/inbox/queries";
import { deliverMessage } from "@/lib/messaging/delivery";
import { assertMessageClaims } from "@/lib/messaging/message-claims";
import { isOptOutRequest } from "@/lib/messaging/opt-out";
import { getActiveRules, recordCorrection } from "@/lib/rules/corrections";
import { isGroundedText } from "@/lib/validations/content";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/server/errors";
import {
  defaultExecutionTracer,
  type ExecutionTracer,
} from "@/lib/server/execution-tracer";
import {
  computeWhatsappWindow,
  type InboxDecisionInput,
  type SimulateInboundInput,
} from "@/lib/validations/inbox";

export class InboxService {
  constructor(
    private readonly dbProvider: () => AppDatabase = getDbTx,
    private readonly classifier: InboxClassifierAgent = defaultInboxClassifierAgent,
    private readonly guardrails: GuardrailEngine = defaultGuardrails,
    private readonly tracer: ExecutionTracer = defaultExecutionTracer,
  ) {}

  public async simulateInbound(
    brand: AccessibleBrand,
    input: SimulateInboundInput,
  ): Promise<InboxThreadItem | null> {
    const db = this.dbProvider();
    const [[brandRow], factRows] = await Promise.all([
      db
        .select({
          id: brands.id,
          automationPaused: brands.automationPaused,
          autoReplyApprovedAt: brands.autoReplyApprovedAt,
        })
        .from(brands)
        .where(eq(brands.id, brand.id))
        .limit(1),
      db
        .select({
          id: brandFacts.id,
          category: brandFacts.category,
          key: brandFacts.key,
          value: brandFacts.value,
          version: brandFacts.version,
        })
        .from(brandFacts)
        .where(eq(brandFacts.brandId, brand.id))
        .orderBy(asc(brandFacts.category), asc(brandFacts.key)),
    ]);

    if (!brandRow) {
      throw new NotFoundError("Brand tidak ditemukan.");
    }

    const startedAt = Date.now();
    const classification = await this.classifier.run({
      messageText: input.message,
      channel: input.channel,
      brandName: brand.name,
      toneOfVoice: brand.toneOfVoice,
      facts: factRows,
      presetTier: input.presetTier,
      rules: await getActiveRules(brand.id),
    });
    const now = new Date();
    const citedFactIds = classification.citedFacts.map((f) => f.id);

    const createdConversationId = await db.transaction(async (tx) => {
      const [lead] = await tx
        .insert(leads)
        .values({
          brandId: brand.id,
          companyName: input.companyName,
          score:
            classification.riskLevel === "sensitif"
              ? 80
              : classification.riskLevel === "aman"
                ? 65
                : 40,
          scoreReason: `Simulasi webhook (${input.channel}): klasifikasi ${classification.riskLevel}.`,
        })
        .returning({ id: leads.id });

      const optOut = isOptOutRequest(input.message);
      const isRisky = !optOut && classification.riskLevel === "berisiko";
      const code = findAttributionCode(input.message);
      if (code) {
        await linkLeadToAttribution(tx, brand.id, lead.id, code);
      }
      const [conv] = await tx
        .insert(conversations)
        .values({
          brandId: brand.id,
          leadId: lead.id,
          channel: input.channel,
          optOut,
          automationEnabled: !isRisky && !optOut,
          escalatedToHuman: isRisky,
          lastInboundAt: now,
          updatedAt: now,
        })
        .returning({ id: conversations.id });

      await tx.insert(messages).values({
        brandId: brand.id,
        conversationId: conv.id,
        direction: "inbound",
        body: input.message,
        riskLevel: classification.riskLevel,
        factIds: citedFactIds,
        createdAt: now,
      });

      const autoReply =
        classification.riskLevel === "aman" &&
        brandRow.autoReplyApprovedAt !== null &&
        !brandRow.automationPaused &&
        isGroundedText(classification.draftBody ?? "", factRows);
      if (optOut || isRisky || !classification.draftBody) {
        // Nothing to send: opted out, escalated, or no grounded draft.
      } else if (autoReply) {
        await tx.insert(messages).values({
          brandId: brand.id,
          conversationId: conv.id,
          direction: "outbound",
          body: classification.draftBody,
          riskLevel: "aman",
          factIds: citedFactIds,
          deliveryStatus: "simulated",
          idempotencyKey: `sim-auto:${conv.id}`,
          createdAt: new Date(now.getTime() + 1000),
        });
      } else {
        await tx.insert(approvalRequests).values({
          brandId: brand.id,
          actionType: "send_message",
          payloadJson: {
            conversationId: conv.id,
            companyName: input.companyName,
            channel: input.channel,
            body: classification.draftBody,
            riskLevel: classification.riskLevel,
            factIds: citedFactIds,
            summary: `Draf balasan untuk ${input.companyName} menunggu persetujuan.`,
          },
          status: "pending",
        });
      }

      await this.tracer.record(
        {
          brandId: brand.id,
          runPrefix: "sim",
          toolName: "classify_inbound_message",
          inputJson: {
            channel: input.channel,
            companyName: input.companyName,
          },
          outputJson: {
            riskLevel: classification.riskLevel,
            factCount: citedFactIds.length,
            automationPaused: brandRow.automationPaused,
            classifierMode: classification.mode,
            model: classification.model,
            ...(classification.guardrailOverride
              ? { guardrailOverride: classification.guardrailOverride }
              : {}),
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return conv.id;
    });

    return getInboxThreadById(brand.id, createdConversationId);
  }

  public async applyDecision(params: {
    session: SessionContext;
    brandId: string;
    conversationId: string;
    input: InboxDecisionInput;
  }): Promise<InboxThreadItem | null> {
    const db = this.dbProvider();
    const [[brandRow], [conversation]] = await Promise.all([
      db
        .select({
          id: brands.id,
          automationPaused: brands.automationPaused,
        })
        .from(brands)
        .where(eq(brands.id, params.brandId))
        .limit(1),
      db
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.id, params.conversationId),
            eq(conversations.brandId, params.brandId),
          ),
        )
        .limit(1),
    ]);

    if (!brandRow || !conversation) {
      throw new NotFoundError("Percakapan tidak ditemukan.");
    }

    const { input, brandId, session } = params;
    const startedAt = Date.now();
    const now = new Date();

    if (
      (input.action === "approve_and_send" ||
        input.action === "send_manual_reply") &&
      conversation.optOut
    ) {
      throw new ConflictError(
        "Kontak ini berstatus opt-out dan tidak diperbolehkan menerima balasan.",
      );
    }

    if (input.action === "approve_and_send" && brandRow.automationPaused) {
      throw new ConflictError(
        "Tombol Krisis aktif. Nonaktifkan Tombol Krisis di header sebelum mengirim balasan AI.",
      );
    }

    switch (input.action) {
      case "approve_and_send":
        await this.approveAndSend({
          brandId,
          session,
          conversation,
          input,
          now,
          startedAt,
        });
        break;
      case "edit_draft":
        await this.editDraft({ brandId, input, startedAt });
        break;
      case "escalate":
        await this.escalateConversation({ brandId, conversation, now, startedAt });
        break;
      case "toggle_opt_out":
        await this.toggleOptOut({ brandId, conversation, input, now, startedAt });
        break;
      case "toggle_automation":
        await this.toggleAutomation({
          brandId,
          conversation,
          input,
          now,
          startedAt,
        });
        break;
      case "send_manual_reply":
        await this.sendManualReply({
          brandId,
          conversation,
          input,
          now,
          startedAt,
        });
        break;
      case "schedule_follow_up":
        await scheduleFollowUp({
          brandId,
          conversation,
          body: input.body!,
          sendAt: new Date(input.sendAt!),
          templateName: input.templateName,
          endorseClaims: input.endorseClaims,
        });
        break;
      case "cancel_follow_up":
        await cancelFollowUp(brandId, input.followUpId!);
        break;
    }

    return getInboxThreadById(brandId, conversation.id);
  }

  private async approveAndSend(params: {
    brandId: string;
    session: SessionContext;
    conversation: typeof conversations.$inferSelect;
    input: InboxDecisionInput;
    now: Date;
    startedAt: number;
  }): Promise<void> {
    const db = this.dbProvider();
    const [approval] = await db
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.id, params.input.approvalId!),
          eq(approvalRequests.brandId, params.brandId),
        ),
      )
      .limit(1);

    if (
      !approval ||
      approval.actionType !== "send_message" ||
      approval.status !== "pending"
    ) {
      throw new NotFoundError(
        "Draf persetujuan tidak ditemukan atau sudah diproses.",
      );
    }

    const payload = approval.payloadJson as {
      conversationId?: string;
      body?: string;
      riskLevel?: "aman" | "sensitif" | "berisiko";
      factIds?: string[];
    };

    if (payload.conversationId !== params.conversation.id) {
      throw new BadRequestError(
        "Draf persetujuan tidak cocok dengan percakapan ini.",
      );
    }

    const finalBody = (params.input.body ?? payload.body ?? "").trim();
    if (finalBody.length < 2) {
      throw new BadRequestError("Isi balasan tidak boleh kosong.");
    }

    const waWindow =
      params.conversation.channel === "whatsapp"
        ? computeWhatsappWindow(params.conversation.lastInboundAt, params.now)
        : { active: true, remainingHours: 24 };

    if (params.conversation.channel === "whatsapp") {
      const waPolicy = this.guardrails.evaluateWhatsappReplyPolicy({
        lastInboundAt: params.conversation.lastInboundAt,
        templateName: params.input.templateName,
        now: params.now,
      });
      if (!waPolicy.allowed) {
        throw new ConflictError(
          waPolicy.reason ?? "Jendela 24 jam WhatsApp Business sudah berakhir.",
        );
      }
    }

    await assertMessageClaims(
      params.brandId,
      finalBody,
      params.input.endorseClaims,
    );

    const outbox: string[] = [];
    await db.transaction(async (tx) => {
      await tx
        .update(approvalRequests)
        .set({
          status: "approved",
          reviewedBy: params.session.user?.id ?? null,
          reviewedAt: params.now,
          payloadJson: {
            ...payload,
            body: finalBody,
            whatsappWindowActive: waWindow.active,
          },
        })
        .where(eq(approvalRequests.id, approval.id));

      const inserted = await tx
        .insert(messages)
        .values({
          brandId: params.brandId,
          conversationId: params.conversation.id,
          direction: "outbound",
          body: finalBody,
          riskLevel: payload.riskLevel ?? "sensitif",
          factIds: Array.isArray(payload.factIds) ? payload.factIds : [],
          templateName: params.input.templateName ?? null,
          deliveryStatus: "pending",
          idempotencyKey: `approval:${approval.id}`,
          createdAt: params.now,
        })
        .onConflictDoNothing()
        .returning({ id: messages.id });
      outbox.push(...inserted.map((row) => row.id));

      await tx
        .update(conversations)
        .set({ updatedAt: params.now })
        .where(eq(conversations.id, params.conversation.id));

      await recordCorrection(tx, params.brandId, {
        source: "inbox",
        before: payload.body,
        after: finalBody,
      });

      await this.tracer.record(
        {
          brandId: params.brandId,
          runPrefix: "inbox",
          toolName: "approval_decision",
          approvalId: approval.id,
          inputJson: {
            conversationId: params.conversation.id,
            channel: params.conversation.channel,
            whatsappWindowActive: waWindow.active,
          },
          outputJson: {
            status: "approved",
            riskLevel: payload.riskLevel ?? "sensitif",
          },
          startedAtMs: params.startedAt,
        },
        tx,
      );
    });

    for (const messageId of outbox) {
      await deliverMessage(messageId);
    }
  }

  private async editDraft(params: {
    brandId: string;
    input: InboxDecisionInput;
    startedAt: number;
  }): Promise<void> {
    const db = this.dbProvider();
    const [approval] = await db
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.id, params.input.approvalId!),
          eq(approvalRequests.brandId, params.brandId),
        ),
      )
      .limit(1);

    if (
      !approval ||
      approval.actionType !== "send_message" ||
      approval.status !== "pending"
    ) {
      throw new NotFoundError("Draf persetujuan tidak ditemukan.");
    }

    const payload = approval.payloadJson as Record<string, unknown>;
    await db.transaction(async (tx) => {
      await tx
        .update(approvalRequests)
        .set({
          payloadJson: {
            ...payload,
            body: params.input.body!,
          },
        })
        .where(eq(approvalRequests.id, approval.id));

      await recordCorrection(tx, params.brandId, {
        source: "inbox",
        before: typeof payload.body === "string" ? payload.body : undefined,
        after: params.input.body!,
      });

      await this.tracer.record(
        {
          brandId: params.brandId,
          runPrefix: "inbox",
          toolName: "edit_inbox_draft",
          approvalId: approval.id,
          inputJson: { conversationId: payload.conversationId },
          outputJson: { edited: true },
          startedAtMs: params.startedAt,
        },
        tx,
      );
    });
  }

  private async escalateConversation(params: {
    brandId: string;
    conversation: typeof conversations.$inferSelect;
    now: Date;
    startedAt: number;
  }): Promise<void> {
    await this.dbProvider().transaction(async (tx) => {
      await tx
        .update(conversations)
        .set({
          escalatedToHuman: true,
          automationEnabled: false,
          updatedAt: params.now,
        })
        .where(eq(conversations.id, params.conversation.id));

      await this.tracer.record(
        {
          brandId: params.brandId,
          runPrefix: "inbox",
          toolName: "escalate_conversation",
          inputJson: { conversationId: params.conversation.id },
          outputJson: { escalatedToHuman: true, automationEnabled: false },
          startedAtMs: params.startedAt,
        },
        tx,
      );
    });
  }

  private async toggleOptOut(params: {
    brandId: string;
    conversation: typeof conversations.$inferSelect;
    input: InboxDecisionInput;
    now: Date;
    startedAt: number;
  }): Promise<void> {
    const nextOptOut = params.input.optOut ?? !params.conversation.optOut;
    await this.dbProvider().transaction(async (tx) => {
      await tx
        .update(conversations)
        .set({
          optOut: nextOptOut,
          automationEnabled: nextOptOut
            ? false
            : params.conversation.automationEnabled,
          updatedAt: params.now,
        })
        .where(eq(conversations.id, params.conversation.id));

      if (nextOptOut) {
        await cancelScheduledFollowUps(
          tx,
          params.conversation.id,
          "Kontak memilih opt-out.",
        );
      }

      await this.tracer.record(
        {
          brandId: params.brandId,
          runPrefix: "inbox",
          toolName: "toggle_opt_out",
          inputJson: {
            conversationId: params.conversation.id,
            optOut: nextOptOut,
          },
          outputJson: { optOut: nextOptOut },
          startedAtMs: params.startedAt,
        },
        tx,
      );
    });
  }

  private async toggleAutomation(params: {
    brandId: string;
    conversation: typeof conversations.$inferSelect;
    input: InboxDecisionInput;
    now: Date;
    startedAt: number;
  }): Promise<void> {
    const nextAutomation =
      params.input.automationEnabled ?? !params.conversation.automationEnabled;
    if (nextAutomation && params.conversation.optOut) {
      throw new ConflictError(
        "Tidak dapat mengaktifkan otomatisasi saat kontak opt-out.",
      );
    }

    await this.dbProvider().transaction(async (tx) => {
      await tx
        .update(conversations)
        .set({
          automationEnabled: nextAutomation,
          escalatedToHuman: nextAutomation
            ? false
            : params.conversation.escalatedToHuman,
          updatedAt: params.now,
        })
        .where(eq(conversations.id, params.conversation.id));

      await this.tracer.record(
        {
          brandId: params.brandId,
          runPrefix: "inbox",
          toolName: "toggle_thread_automation",
          inputJson: {
            conversationId: params.conversation.id,
            automationEnabled: nextAutomation,
          },
          outputJson: { automationEnabled: nextAutomation },
          startedAtMs: params.startedAt,
        },
        tx,
      );
    });
  }

  private async sendManualReply(params: {
    brandId: string;
    conversation: typeof conversations.$inferSelect;
    input: InboxDecisionInput;
    now: Date;
    startedAt: number;
  }): Promise<void> {
    if (params.conversation.channel === "whatsapp") {
      const waPolicy = this.guardrails.evaluateWhatsappReplyPolicy({
        lastInboundAt: params.conversation.lastInboundAt,
        templateName: params.input.templateName,
        now: params.now,
      });
      if (!waPolicy.allowed) {
        throw new ConflictError(
          waPolicy.reason ?? "Jendela 24 jam WhatsApp Business sudah berakhir.",
        );
      }
    }

    await assertMessageClaims(
      params.brandId,
      params.input.body!,
      params.input.endorseClaims,
    );

    const outbox: string[] = [];
    await this.dbProvider().transaction(async (tx) => {
      const inserted = await tx
        .insert(messages)
        .values({
          brandId: params.brandId,
          conversationId: params.conversation.id,
          direction: "outbound",
          body: params.input.body!,
          riskLevel: null,
          factIds: [],
          templateName: params.input.templateName ?? null,
          deliveryStatus: "pending",
          idempotencyKey: `manual:${params.conversation.id}:${randomBytes(6).toString("hex")}`,
          createdAt: params.now,
        })
        .returning({ id: messages.id });
      outbox.push(...inserted.map((row) => row.id));

      await tx
        .update(conversations)
        .set({ updatedAt: params.now })
        .where(eq(conversations.id, params.conversation.id));

      await this.tracer.record(
        {
          brandId: params.brandId,
          runPrefix: "inbox",
          toolName: "send_manual_message",
          inputJson: {
            conversationId: params.conversation.id,
            channel: params.conversation.channel,
          },
          outputJson: { queued: true },
          startedAtMs: params.startedAt,
        },
        tx,
      );
    });

    for (const messageId of outbox) {
      await deliverMessage(messageId);
    }
  }
}

export const defaultInboxService = new InboxService();
