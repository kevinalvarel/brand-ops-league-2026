import "server-only";

import { and, eq } from "drizzle-orm";

import { getDbTx, type AppDatabase, type AppTransaction } from "@/db";
import {
  approvalRequests,
  brands,
  campaigns,
  contentDrafts,
  conversations,
  messages,
} from "@/db/schema";
import {
  defaultClaimCheckerAgent,
  type ClaimCheckerAgent,
} from "@/lib/agents/claim-checker";
import {
  getApprovalsForBrand,
  type ApprovalItem,
} from "@/lib/approvals/queries";
import type { SessionContext } from "@/lib/auth/types";
import { findStaleTokens, staleTokens } from "@/lib/claims/claim-text";
import {
  loadDraftClaimLinks,
  loadStudioFacts,
  mergeClaims,
  replaceDraftClaimLinks,
} from "@/lib/claims/draft-claims";
import { defaultGuardrails, type GuardrailEngine } from "@/lib/guardrails/policy";
import { deliverMessage } from "@/lib/messaging/delivery";
import { recordCorrection } from "@/lib/rules/corrections";
import { assertMessageClaims } from "@/lib/messaging/message-claims";
import { ConflictError, NotFoundError } from "@/lib/server/errors";
import {
  defaultExecutionTracer,
  type ExecutionTracer,
} from "@/lib/server/execution-tracer";
import type { ApprovalDecisionInput } from "@/lib/validations/approvals";
import {
  computeOverallClaimStatus,
  type ExtractedClaim,
} from "@/lib/validations/content";

interface DraftReview {
  draft: typeof contentDrafts.$inferSelect;
  caption: string;
  claims: ExtractedClaim[];
}

interface ApprovalExecutionContext {
  tx: AppTransaction;
  brandId: string;
  approval: typeof approvalRequests.$inferSelect;
  payload: Record<string, unknown>;
  input: ApprovalDecisionInput;
  now: Date;
  review: DraftReview | null;
  outbox: string[];
}

type ApprovalApproveHandler = (
  ctx: ApprovalExecutionContext,
) => Promise<{ error: string; status: number } | null>;

/**
 * Coordinates server-side approval decisions using a strategy map per `actionType`
 * while enforcing Crisis Lock, Claim Lock, Opt-out Lock, and WhatsApp 24h rules.
 */
export class ApprovalService {
  private readonly approveHandlers: Record<string, ApprovalApproveHandler>;

  constructor(
    private readonly dbProvider: () => AppDatabase = getDbTx,
    private readonly guardrails: GuardrailEngine = defaultGuardrails,
    private readonly tracer: ExecutionTracer = defaultExecutionTracer,
    private readonly claimChecker: ClaimCheckerAgent = defaultClaimCheckerAgent,
  ) {
    this.approveHandlers = {
      publish_post: (ctx) => this.approveDraft(ctx),
      review_outdated_claims: (ctx) => this.approveDraft(ctx),
      send_message: (ctx) => this.approveSendMessage(ctx),
      send_outreach: (ctx) => this.approveSendOutreach(ctx),
      plan_campaign: (ctx) => this.approvePlanCampaign(ctx),
    };
  }

  public async decide(params: {
    session: SessionContext;
    brandId: string;
    approvalId: string;
    input: ApprovalDecisionInput;
  }): Promise<{ approval: ApprovalItem | null; approvals: ApprovalItem[] }> {
    const db = this.dbProvider();
    const [[brandRow], [approval]] = await Promise.all([
      db
        .select({ id: brands.id, automationPaused: brands.automationPaused })
        .from(brands)
        .where(eq(brands.id, params.brandId))
        .limit(1),
      db
        .select()
        .from(approvalRequests)
        .where(
          and(
            eq(approvalRequests.id, params.approvalId),
            eq(approvalRequests.brandId, params.brandId),
          ),
        )
        .limit(1),
    ]);

    if (!brandRow || !approval) {
      throw new NotFoundError("Permintaan persetujuan tidak ditemukan.");
    }

    if (approval.status !== "pending") {
      throw new ConflictError(
        "Permintaan persetujuan ini sudah diproses sebelumnya.",
      );
    }

    const { decision, editedBody, editedSubject, reason } = params.input;
    const payload = (approval.payloadJson ?? {}) as Record<string, unknown>;
    const now = new Date();
    const startedAt = Date.now();

    if (decision === "approved" && brandRow.automationPaused) {
      throw new ConflictError(
        "Crisis Lock aktif: Tombol Krisis sedang menahan seluruh persetujuan eksekusi. Nonaktifkan Tombol Krisis di header terlebih dahulu.",
      );
    }

    // Claim checks call the model, so they run before the transaction opens.
    let review: DraftReview | null = null;
    if (decision === "approved") {
      if (
        approval.actionType === "publish_post" ||
        approval.actionType === "review_outdated_claims"
      ) {
        review = await this.reviewDraft(
          params.brandId,
          approval.actionType,
          payload,
          params.input,
        );
      } else if (
        approval.actionType === "send_message" ||
        approval.actionType === "send_outreach"
      ) {
        await assertMessageClaims(
          params.brandId,
          editedBody ?? (typeof payload.body === "string" ? payload.body : ""),
          params.input.endorseClaims,
        );
      }
    }

    const outbox: string[] = [];
    const outcome = await db.transaction(async (tx) => {
      if (decision === "rejected") {
        await this.rejectApproval({
          tx,
          session: params.session,
          brandId: params.brandId,
          approval,
          payload,
          reason,
          now,
          startedAt,
        });
        return { error: null as string | null, status: 200 };
      }

      const handler = this.approveHandlers[approval.actionType];
      if (handler) {
        const failure = await handler({
          tx,
          brandId: params.brandId,
          approval,
          payload,
          input: params.input,
          now,
          review,
          outbox,
        });
        if (failure) {
          return failure;
        }
      }

      await tx
        .update(approvalRequests)
        .set({
          status: "approved",
          reviewedBy: params.session.user?.id ?? null,
          reviewedAt: now,
          payloadJson: {
            ...payload,
            ...(editedBody ? { body: editedBody } : {}),
            ...(editedSubject ? { subject: editedSubject } : {}),
            ...(params.input.endorseClaims ? { endorsedClaims: true } : {}),
          },
        })
        .where(eq(approvalRequests.id, approval.id));

      if (editedBody) {
        const original = payload.proposedCaption ?? payload.body;
        await recordCorrection(tx, params.brandId, {
          source: "approval",
          before: typeof original === "string" ? original : review?.draft.caption,
          after: editedBody,
        });
      }

      await this.tracer.record(
        {
          brandId: params.brandId,
          runPrefix: "appr",
          toolName: "approval_decision",
          approvalId: approval.id,
          inputJson: { actionType: approval.actionType, decision },
          outputJson: { status: "approved" },
          startedAtMs: startedAt,
        },
        tx,
      );

      return { error: null as string | null, status: 200 };
    });

    if (outcome.error) {
      if (outcome.status === 404) {
        throw new NotFoundError(outcome.error);
      }
      throw new ConflictError(outcome.error);
    }

    for (const messageId of outbox) {
      await deliverMessage(messageId);
    }

    const approvals = await getApprovalsForBrand(params.brandId);
    const updated = approvals.find((item) => item.id === approval.id) ?? null;

    return { approval: updated, approvals };
  }

  /** Verifies the exact text that is about to be approved against current facts. */
  private async reviewDraft(
    brandId: string,
    actionType: string,
    payload: Record<string, unknown>,
    input: ApprovalDecisionInput,
  ): Promise<DraftReview | null> {
    if (typeof payload.draftId !== "string") {
      return null;
    }

    const db = this.dbProvider();
    const [draft] = await db
      .select()
      .from(contentDrafts)
      .where(
        and(
          eq(contentDrafts.id, payload.draftId),
          eq(contentDrafts.brandId, brandId),
        ),
      )
      .limit(1);

    if (!draft) {
      throw new NotFoundError("Draf konten terkait tidak ditemukan.");
    }
    if (draft.status === "published") {
      throw new ConflictError("Konten ini sudah terbit.");
    }

    const isFactReview = actionType === "review_outdated_claims";
    const proposed =
      isFactReview && typeof payload.proposedCaption === "string"
        ? payload.proposedCaption
        : undefined;
    const caption = input.editedBody ?? proposed ?? draft.caption;
    const previous = await loadDraftClaimLinks(db, brandId, draft.id);
    const needsCheck = isFactReview || caption !== draft.caption;
    let claims: ExtractedClaim[] = previous.map((link) => ({ ...link }));

    if (needsCheck) {
      const facts = await loadStudioFacts(db, brandId);
      if (
        isFactReview &&
        !input.endorseClaims &&
        typeof payload.previousValue === "string"
      ) {
        const stale = findStaleTokens(
          caption,
          staleTokens(
            [payload.previousValue],
            facts.map((fact) => fact.value),
          ),
        );
        if (stale.length > 0) {
          throw new ConflictError(
            `Caption masih memuat nilai lama (${stale.join(", ")}). Sunting teksnya sebelum menyetujui.`,
            { needsEndorsement: true },
          );
        }
      }

      const outcome = await this.claimChecker.run({ caption, facts });
      // Approving the review confirms narrative claims against the new fact version.
      const synced = previous.map((link) =>
        isFactReview &&
        link.factId === payload.factId &&
        link.status === "kedaluwarsa" &&
        typeof payload.newVersion === "number"
          ? {
              ...link,
              status: "bersumber" as const,
              factVersionUsed: payload.newVersion,
            }
          : link,
      );
      claims = mergeClaims(caption, outcome.claims, synced, {
        keepNarrative: outcome.mode === "deterministic_fallback",
      });
    }

    const claimStatus = needsCheck
      ? computeOverallClaimStatus(claims)
      : draft.claimStatus;
    if (claimStatus !== "bersumber" && !input.endorseClaims) {
      const list = claims
        .filter((claim) => claim.status !== "bersumber")
        .map((claim) => `"${claim.claimText}"`)
        .join(", ");
      throw new ConflictError(
        `Claim Lock aktif: klaim belum bersumber${list ? ` (${list})` : ""}. Perbaiki teksnya atau sahkan klaim.`,
        { needsEndorsement: true },
      );
    }

    if (input.endorseClaims) {
      claims = claims.map((claim) =>
        claim.status === "bersumber"
          ? claim
          : {
              ...claim,
              status: "bersumber",
              factId: null,
              factVersionUsed: 0,
            },
      );
    }

    return { draft, caption, claims };
  }

  private async rejectApproval(params: {
    tx: AppTransaction;
    session: SessionContext;
    brandId: string;
    approval: typeof approvalRequests.$inferSelect;
    payload: Record<string, unknown>;
    reason?: string;
    now: Date;
    startedAt: number;
  }): Promise<void> {
    const { tx, session, brandId, approval, payload, reason, now, startedAt } =
      params;

    await tx
      .update(approvalRequests)
      .set({
        status: "rejected",
        reviewedBy: session.user?.id ?? null,
        reviewedAt: now,
        payloadJson: {
          ...payload,
          rejectionReason: reason ?? null,
        },
      })
      .where(eq(approvalRequests.id, approval.id));

    let rejectedText =
      typeof payload.body === "string" ? payload.body : undefined;
    if (
      approval.actionType === "publish_post" &&
      typeof payload.draftId === "string"
    ) {
      const [draft] = await tx
        .update(contentDrafts)
        .set({ approvalStatus: "rejected", updatedAt: now })
        .where(
          and(
            eq(contentDrafts.id, payload.draftId),
            eq(contentDrafts.brandId, brandId),
          ),
        )
        .returning({ caption: contentDrafts.caption });
      rejectedText = draft?.caption;
    } else if (
      approval.actionType === "plan_campaign" &&
      typeof payload.campaignId === "string"
    ) {
      await tx
        .update(campaigns)
        .set({ status: "rejected", updatedAt: now })
        .where(
          and(
            eq(campaigns.id, payload.campaignId),
            eq(campaigns.brandId, brandId),
          ),
        );
    }

    if (reason) {
      await recordCorrection(tx, brandId, {
        source: "approval",
        before: rejectedText,
        reason,
      });
    }

    await this.tracer.record(
      {
        brandId,
        runPrefix: "appr",
        toolName: "approval_decision",
        approvalId: approval.id,
        inputJson: { actionType: approval.actionType, decision: "rejected" },
        outputJson: { status: "rejected" },
        startedAtMs: startedAt,
      },
      tx,
    );
  }

  private async approveDraft(
    ctx: ApprovalExecutionContext,
  ): Promise<{ error: string; status: number } | null> {
    if (!ctx.review) {
      return null;
    }
    const { draft, caption, claims } = ctx.review;

    const claimStatus = await replaceDraftClaimLinks(
      ctx.tx,
      ctx.brandId,
      draft.id,
      claims,
    );
    await ctx.tx
      .update(contentDrafts)
      .set({
        caption,
        claimStatus,
        approvalStatus: "approved",
        status:
          draft.scheduledAt && draft.scheduledAt > ctx.now
            ? "scheduled"
            : "ready",
        updatedAt: ctx.now,
      })
      .where(eq(contentDrafts.id, draft.id));

    return null;
  }

  private async approveSendMessage(
    ctx: ApprovalExecutionContext,
  ): Promise<{ error: string; status: number } | null> {
    if (typeof ctx.payload.conversationId !== "string") {
      return null;
    }

    const [conv] = await ctx.tx
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.id, ctx.payload.conversationId),
          eq(conversations.brandId, ctx.brandId),
        ),
      )
      .limit(1);

    if (!conv) {
      return { error: "Percakapan terkait tidak ditemukan.", status: 404 };
    }

    if (conv.optOut) {
      return {
        error:
          "Opt-out Lock aktif: kontak ini telah memilih opt-out sehingga balasan diblokir.",
        status: 409,
      };
    }

    const templateName =
      ctx.input.templateName ??
      (typeof ctx.payload.templateName === "string"
        ? ctx.payload.templateName
        : null);
    if (conv.channel === "whatsapp") {
      const waPolicy = this.guardrails.evaluateWhatsappReplyPolicy({
        lastInboundAt: conv.lastInboundAt,
        templateName,
        now: ctx.now,
      });
      if (!waPolicy.allowed) {
        return {
          error:
            waPolicy.reason ??
            "Jendela 24 jam WhatsApp Business sudah berakhir.",
          status: 409,
        };
      }
    }

    const finalBody =
      ctx.input.editedBody ??
      (typeof ctx.payload.body === "string" ? ctx.payload.body : "");
    const factIds = Array.isArray(ctx.payload.factIds)
      ? ctx.payload.factIds.filter(
          (id): id is string => typeof id === "string",
        )
      : [];

    const inserted = await ctx.tx
      .insert(messages)
      .values({
        brandId: ctx.brandId,
        conversationId: conv.id,
        direction: "outbound",
        body: finalBody,
        riskLevel:
          ctx.payload.riskLevel === "aman" ||
          ctx.payload.riskLevel === "berisiko" ||
          ctx.payload.riskLevel === "sensitif"
            ? ctx.payload.riskLevel
            : "sensitif",
        factIds,
        templateName,
        deliveryStatus: "pending",
        idempotencyKey: `approval:${ctx.approval.id}`,
        createdAt: ctx.now,
      })
      .onConflictDoNothing()
      .returning({ id: messages.id });
    ctx.outbox.push(...inserted.map((row) => row.id));

    await ctx.tx
      .update(conversations)
      .set({ updatedAt: ctx.now })
      .where(eq(conversations.id, conv.id));

    return null;
  }

  private async approveSendOutreach(
    ctx: ApprovalExecutionContext,
  ): Promise<{ error: string; status: number } | null> {
    if (typeof ctx.payload.leadId !== "string") {
      return null;
    }

    const channel =
      ctx.payload.channel === "whatsapp" ? "whatsapp" : "email";
    const [existingConv] = await ctx.tx
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.brandId, ctx.brandId),
          eq(conversations.leadId, ctx.payload.leadId),
          eq(conversations.channel, channel),
        ),
      )
      .limit(1);

    if (existingConv?.optOut) {
      return {
        error: "Opt-out Lock aktif: kontak prospek ini berstatus opt-out.",
        status: 409,
      };
    }

    const convId =
      existingConv?.id ??
      (
        await ctx.tx
          .insert(conversations)
          .values({
            brandId: ctx.brandId,
            leadId: ctx.payload.leadId,
            channel,
            optOut: false,
            automationEnabled: true,
            escalatedToHuman: false,
            updatedAt: ctx.now,
          })
          .returning({ id: conversations.id })
      )[0].id;

    const finalBody =
      ctx.input.editedBody ??
      (typeof ctx.payload.body === "string" ? ctx.payload.body : "");
    const factIds = Array.isArray(ctx.payload.factIds)
      ? ctx.payload.factIds.filter(
          (id): id is string => typeof id === "string",
        )
      : [];

    const inserted = await ctx.tx
      .insert(messages)
      .values({
        brandId: ctx.brandId,
        conversationId: convId,
        direction: "outbound",
        body: finalBody,
        riskLevel: "sensitif",
        factIds,
        subject:
          ctx.input.editedSubject ??
          (typeof ctx.payload.subject === "string"
            ? ctx.payload.subject
            : null),
        templateName: ctx.input.templateName ?? null,
        deliveryStatus: "pending",
        idempotencyKey: `outreach:${ctx.approval.id}`,
        createdAt: ctx.now,
      })
      .onConflictDoNothing()
      .returning({ id: messages.id });
    ctx.outbox.push(...inserted.map((row) => row.id));

    return null;
  }

  private async approvePlanCampaign(
    ctx: ApprovalExecutionContext,
  ): Promise<{ error: string; status: number } | null> {
    if (typeof ctx.payload.campaignId !== "string") {
      return null;
    }

    await ctx.tx
      .update(campaigns)
      .set({ status: "active", updatedAt: ctx.now })
      .where(
        and(
          eq(campaigns.id, ctx.payload.campaignId),
          eq(campaigns.brandId, ctx.brandId),
        ),
      );

    return null;
  }
}

export const defaultApprovalService = new ApprovalService();
