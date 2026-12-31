import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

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
  type InboxClassifierAgentResult,
} from "@/lib/agents/inbox-classifier";
import { findAttributionCode, linkLeadToAttribution } from "@/lib/attribution";
import { cancelScheduledFollowUps } from "@/lib/follow-ups/follow-up-service";
import { defaultGuardrails, type GuardrailEngine } from "@/lib/guardrails/policy";
import { deliverMessage } from "@/lib/messaging/delivery";
import { isOptOutRequest } from "@/lib/messaging/opt-out";
import { getActiveRules } from "@/lib/rules/corrections";
import { ConflictError, NotFoundError } from "@/lib/server/errors";
import { isGroundedText } from "@/lib/validations/content";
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
  /** `form` is the public contact page: it never auto-sends and opens no 24h window. */
  source?: "webhook" | "form";
  attributionCode?: string | null;
}

export interface InboundWebhookResult {
  deduplicated: boolean;
  ok: true;
  conversationId?: string;
  riskLevel?: "aman" | "sensitif" | "berisiko";
  actionTaken?: string;
}

const OPT_OUT_RESULT: InboxClassifierAgentResult = {
  riskLevel: "aman",
  draftBody: null,
  citedFacts: [],
  intentSummary: "Permintaan berhenti menerima pesan.",
  leadScoreDelta: -20,
  mode: "deterministic_fallback",
  model: "opt_out_guard",
  latencyMs: 0,
};

/**
 * Unified inbound pipeline shared by WhatsApp Business, Email, and the contact form.
 * Enforces idempotency, AI 3-tier classification, Crisis Lock, Opt-out Lock,
 * the owner's auto-reply consent, and content attribution.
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
    const fromForm = input.source === "form";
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
        autoReplyApprovedAt: brands.autoReplyApprovedAt,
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

    const optOutRequested = isOptOutRequest(input.body);
    const classified = optOutRequested
      ? OPT_OUT_RESULT
      : await this.classifier.run({
          messageText: input.body,
          channel: input.channel,
          brandName: brandRow.name,
          toneOfVoice: brandRow.toneOfVoice,
          facts,
          presetTier: "auto",
          rules: await getActiveRules(brandRow.id),
        });

    const outbox: string[] = [];
    const outcome = await db.transaction(async (tx) => {
      // Providers format numbers differently, so compare digits and lowercase email.
      const contactMatch = isWhatsapp
        ? sql`regexp_replace(coalesce(${leads.contactPhone}, ''), '[^0-9]', '', 'g') = ${input.contactIdentifier.replace(/\D/g, "")}`
        : sql`lower(${leads.contactEmail}) = ${input.contactIdentifier.toLowerCase()}`;
      let [lead] = await tx
        .select({
          id: leads.id,
          companyName: leads.companyName,
          score: leads.score,
        })
        .from(leads)
        .where(and(eq(leads.brandId, brandRow.id), contactMatch))
        .limit(1);

      const channelLabel = fromForm
        ? "formulir kontak"
        : isWhatsapp
          ? "WhatsApp Business"
          : "Email";

      if (!lead) {
        const initialScore = Math.max(
          0,
          Math.min(100, 55 + classified.leadScoreDelta),
        );
        [lead] = await tx
          .insert(leads)
          .values({
            brandId: brandRow.id,
            companyName: input.senderName ?? input.contactIdentifier,
            ...(isWhatsapp
              ? { contactPhone: input.contactIdentifier }
              : { contactEmail: input.contactIdentifier }),
            score: initialScore,
            scoreReason: `Masuk dari ${channelLabel}: ${classified.intentSummary}`,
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

      const code = input.attributionCode ?? findAttributionCode(input.body);
      if (code) {
        await linkLeadToAttribution(tx, brandRow.id, lead.id, code);
      }

      const inboundWindow = fromForm ? {} : { lastInboundAt: input.inboundAt };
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
            ...inboundWindow,
            updatedAt: input.inboundAt,
          })
          .returning();
      } else {
        [conv] = await tx
          .update(conversations)
          .set({ ...inboundWindow, updatedAt: input.inboundAt })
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

      await cancelScheduledFollowUps(tx, conv.id, "Pelanggan sudah membalas.");

      let actionTaken = "logged_only";

      if (optOutRequested) {
        await tx
          .update(conversations)
          .set({ optOut: true, automationEnabled: false })
          .where(eq(conversations.id, conv.id));
        actionTaken = "opted_out";
      } else if (classified.riskLevel === "berisiko") {
        // Escalation hands the thread to a person, so no automation lock applies.
        await tx
          .update(conversations)
          .set({ escalatedToHuman: true, automationEnabled: false })
          .where(eq(conversations.id, conv.id));
        actionTaken = "escalated_to_human";
      } else if (
        classified.draftBody &&
        this.guardrails.canAutoReply({
          automationPaused: brandRow.automationPaused,
          optOut: conv.optOut,
          conversationAutomationEnabled: conv.automationEnabled,
        })
      ) {
        if (
          classified.riskLevel === "aman" &&
          brandRow.autoReplyApprovedAt &&
          !fromForm &&
          // A model can cite a real fact and still invent a number.
          isGroundedText(classified.draftBody, facts)
        ) {
          const inserted = await tx
            .insert(messages)
            .values({
              brandId: brandRow.id,
              conversationId: conv.id,
              direction: "outbound",
              body: classified.draftBody,
              riskLevel: "aman",
              factIds: citedFactIds,
              subject: input.subject ? `Re: ${input.subject}` : null,
              deliveryStatus: "pending",
              idempotencyKey: `${idempotencyPrefix}-reply:${input.messageId}`,
              createdAt: new Date(input.inboundAt.getTime() + 1000),
            })
            .onConflictDoNothing()
            .returning({ id: messages.id });
          outbox.push(...inserted.map((row) => row.id));
          actionTaken = "auto_replied";
        } else {
          await tx.insert(approvalRequests).values({
            brandId: brandRow.id,
            actionType: "send_message",
            payloadJson: {
              conversationId: conv.id,
              companyName: lead.companyName,
              channel: input.channel,
              riskLevel: classified.riskLevel,
              body: classified.draftBody,
              factIds: citedFactIds,
              summary: `Draf balasan ${channelLabel} untuk ${lead.companyName} menunggu persetujuan.`,
            },
            status: "pending",
          });
          actionTaken = "queued_for_approval";
        }
      }

      await this.tracer.record(
        {
          brandId: brandRow.id,
          runPrefix: idempotencyPrefix,
          toolName: fromForm
            ? "contact_form_inbound"
            : isWhatsapp
              ? "webhook_whatsapp_inbound"
              : "webhook_email_inbound",
          inputJson: { messageId: input.messageId },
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

    for (const messageId of outbox) {
      await deliverMessage(messageId);
    }

    return { deduplicated: false, ok: true, ...outcome };
  }
}

export const defaultInboundWebhookProcessor = new InboundWebhookProcessor();
export { ConflictError };
