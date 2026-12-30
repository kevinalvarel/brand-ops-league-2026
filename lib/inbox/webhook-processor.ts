import "server-only";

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
import { defaultGuardrails, type GuardrailEngine } from "@/lib/guardrails/policy";
import { ConflictError, NotFoundError } from "@/lib/server/errors";
import {
  defaultExecutionTracer,
  type ExecutionTracer,
} from "@/lib/server/execution-tracer";

export interface NormalizedInboundWebhook {
  channel: "whatsapp" | "email";
  brandId: string;
  messageId: string;
  contactIdentifier: string;
  senderName?: string;
  subject?: string;
  body: string;
  inboundAt: Date;
}

export interface InboundWebhookResult {
  deduplicated: boolean;
  ok: true;
  conversationId?: string;
  riskLevel?: "aman" | "sensitif" | "berisiko";
  actionTaken?: string;
}

/**
 * Unified inbound webhook pipeline shared across WhatsApp Business and Email.
 * Enforces idempotency, AI 3-tier classification, Crisis Lock, Opt-out Lock,
 * and WhatsApp 24-hour freeform messaging window.
 */
export class InboundWebhookProcessor {
  constructor(
    private readonly dbProvider: () => AppDatabase = getDbTx,
    private readonly classifier: InboxClassifierAgent = defaultInboxClassifierAgent,
    private readonly guardrails: GuardrailEngine = defaultGuardrails,
    private readonly tracer: ExecutionTracer = defaultExecutionTracer,
  ) {}

  public async process(
    input: NormalizedInboundWebhook,
  ): Promise<InboundWebhookResult> {
    const db = this.dbProvider();
    const startedAt = Date.now();
    const isWhatsapp = input.channel === "whatsapp";
    const idempotencyPrefix = isWhatsapp ? "wa" : "email";
    const inboundIdempotencyKey = `${idempotencyPrefix}:${input.messageId}`;

    const [duplicate] = await db
      .select({ id: messages.id })
      .from(messages)
      .where(eq(messages.idempotencyKey, inboundIdempotencyKey))
      .limit(1);

    if (duplicate) {
      return { deduplicated: true, ok: true };
    }

    const [brandRow] = await db
      .select({
        id: brands.id,
        name: brands.name,
        toneOfVoice: brands.toneOfVoice,
        automationPaused: brands.automationPaused,
      })
      .from(brands)
      .where(eq(brands.id, input.brandId))
      .limit(1);

    if (!brandRow) {
      throw new NotFoundError("Brand tujuan tidak ditemukan.");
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

    const classified = await this.classifier.run({
      messageText: input.body,
      channel: input.channel,
      brandName: brandRow.name,
      toneOfVoice: brandRow.toneOfVoice,
      facts,
      presetTier: "auto",
    });

    const outcome = await db.transaction(async (tx) => {
      const contactColumn = isWhatsapp ? leads.contactPhone : leads.contactEmail;
      let [lead] = await tx
        .select({
          id: leads.id,
          companyName: leads.companyName,
          score: leads.score,
        })
        .from(leads)
        .where(
          and(
            eq(leads.brandId, brandRow.id),
            eq(contactColumn, input.contactIdentifier),
          ),
        )
        .limit(1);

      if (!lead) {
        const initialScore = Math.max(
          0,
          Math.min(100, 55 + classified.leadScoreDelta),
        );
        const channelLabel = isWhatsapp ? "WhatsApp Business" : "Email";
        [lead] = await tx
          .insert(leads)
          .values({
            brandId: brandRow.id,
            companyName: input.senderName ?? input.contactIdentifier,
            ...(isWhatsapp
              ? { contactPhone: input.contactIdentifier }
              : { contactEmail: input.contactIdentifier }),
            score: initialScore,
            scoreReason: `Masuk dari webhook ${channelLabel}: ${classified.intentSummary}`,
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
          .set({ score: nextScore, updatedAt: input.inboundAt })
          .where(eq(leads.id, lead.id));
      }

      let [conv] = await tx
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.brandId, brandRow.id),
            eq(conversations.leadId, lead.id),
            eq(conversations.channel, input.channel),
          ),
        )
        .limit(1);

      if (!conv) {
        [conv] = await tx
          .insert(conversations)
          .values({
            brandId: brandRow.id,
            leadId: lead.id,
            channel: input.channel,
            optOut: false,
            automationEnabled: true,
            escalatedToHuman: false,
            lastInboundAt: input.inboundAt,
            updatedAt: input.inboundAt,
          })
          .returning();
      } else {
        [conv] = await tx
          .update(conversations)
          .set({
            lastInboundAt: input.inboundAt,
            updatedAt: input.inboundAt,
          })
          .where(eq(conversations.id, conv.id))
          .returning();
      }

      const inboundBody =
        !isWhatsapp && input.subject
          ? `[${input.subject}] ${input.body}`
          : input.body;
      const citedFactIds = classified.citedFacts.map((f) => f.id);

      await tx.insert(messages).values({
        brandId: brandRow.id,
        conversationId: conv.id,
        direction: "inbound",
        body: inboundBody,
        riskLevel: classified.riskLevel,
        factIds: citedFactIds,
        idempotencyKey: inboundIdempotencyKey,
        createdAt: input.inboundAt,
      });

      const canReplyAutomatically = this.guardrails.canAutoReply({
        automationPaused: brandRow.automationPaused,
        optOut: conv.optOut,
        conversationAutomationEnabled: conv.automationEnabled,
      });

      let actionTaken = "logged_only";

      if (canReplyAutomatically) {
        if (classified.riskLevel === "aman" && classified.draftBody) {
          const waWindowOk = isWhatsapp
            ? this.guardrails.evaluateWhatsappReplyPolicy({
                lastInboundAt: input.inboundAt,
              }).allowed
            : true;

          if (waWindowOk) {
            await tx
              .insert(messages)
              .values({
                brandId: brandRow.id,
                conversationId: conv.id,
                direction: "outbound",
                body: classified.draftBody,
                riskLevel: "aman",
                factIds: citedFactIds,
                idempotencyKey: `${idempotencyPrefix}-reply:${input.messageId}`,
                createdAt: new Date(input.inboundAt.getTime() + 1000),
              })
              .onConflictDoNothing();
            actionTaken = "auto_replied";
          }
        } else if (classified.riskLevel === "sensitif" && classified.draftBody) {
          const channelDisplay = isWhatsapp ? "WhatsApp" : "Email";
          await tx.insert(approvalRequests).values({
            brandId: brandRow.id,
            actionType: "send_message",
            payloadJson: {
              conversationId: conv.id,
              companyName: lead.companyName,
              channel: input.channel,
              riskLevel: "sensitif",
              body: classified.draftBody,
              factIds: citedFactIds,
              summary: `Draf balasan ${channelDisplay} untuk ${lead.companyName} menunggu persetujuan.`,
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

      await this.tracer.record(
        {
          brandId: brandRow.id,
          runPrefix: idempotencyPrefix,
          toolName: isWhatsapp
            ? "webhook_whatsapp_inbound"
            : "webhook_email_inbound",
          inputJson: {
            messageId: input.messageId,
            ...(isWhatsapp
              ? { fromPhone: input.contactIdentifier }
              : { fromEmail: input.contactIdentifier }),
          },
          outputJson: {
            riskLevel: classified.riskLevel,
            actionTaken,
            classifierMode: classified.mode,
            model: classified.model,
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return {
        conversationId: conv.id,
        riskLevel: classified.riskLevel,
        actionTaken,
      };
    });

    return { deduplicated: false, ok: true, ...outcome };
  }
}

export const defaultInboundWebhookProcessor = new InboundWebhookProcessor();
export { ConflictError };
