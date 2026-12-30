import "server-only";

import { and, eq } from "drizzle-orm";

import { getDbTx, type AppDatabase, type AppTransaction } from "@/db";
import {
  approvalRequests,
  brands,
  campaigns,
  contentDrafts,
  conversations,
  draftFactLinks,
  messages,
} from "@/db/schema";
import {
  getApprovalsForBrand,
  type ApprovalItem,
} from "@/lib/approvals/queries";
import type { SessionContext } from "@/lib/auth/types";
import { defaultGuardrails, type GuardrailEngine } from "@/lib/guardrails/policy";
import { ConflictError, NotFoundError } from "@/lib/server/errors";
import {
  defaultExecutionTracer,
  type ExecutionTracer,
} from "@/lib/server/execution-tracer";
import type { ApprovalDecisionInput } from "@/lib/validations/approvals";
import { computeOverallClaimStatus } from "@/lib/validations/content";

interface ApprovalExecutionContext {
  tx: AppTransaction;
  brandId: string;
  approval: typeof approvalRequests.$inferSelect;
  payload: Record<string, unknown>;
  input: ApprovalDecisionInput;
  now: Date;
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
  ) {
    this.approveHandlers = {
      publish_post: (ctx) => this.approvePublishPost(ctx),
      review_outdated_claims: (ctx) => this.approveReviewOutdatedClaims(ctx),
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
          },
        })
        .where(eq(approvalRequests.id, approval.id));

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

    const approvals = await getApprovalsForBrand(params.brandId);
    const updated = approvals.find((item) => item.id === approval.id) ?? null;

    return { approval: updated, approvals };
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

    if (
      approval.actionType === "publish_post" &&
      typeof payload.draftId === "string"
    ) {
      await tx
        .update(contentDrafts)
        .set({ approvalStatus: "rejected", updatedAt: now })
        .where(
          and(
            eq(contentDrafts.id, payload.draftId),
            eq(contentDrafts.brandId, brandId),
          ),
        );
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

  private async approvePublishPost(
    ctx: ApprovalExecutionContext,
  ): Promise<{ error: string; status: number } | null> {
    if (typeof ctx.payload.draftId !== "string") {
      return null;
    }

    const [draft] = await ctx.tx
      .select()
      .from(contentDrafts)
      .where(
        and(
          eq(contentDrafts.id, ctx.payload.draftId),
          eq(contentDrafts.brandId, ctx.brandId),
        ),
      )
      .limit(1);

    if (!draft) {
      return { error: "Draf konten terkait tidak ditemukan.", status: 404 };
    }

    if (draft.claimStatus !== "bersumber") {
      return {
        error:
          "Claim Lock aktif: draf masih memiliki klaim kedaluwarsa atau tanpa sumber. Selesaikan di tab Cek Klaim terlebih dahulu.",
        status: 409,
      };
    }

    await ctx.tx
      .update(contentDrafts)
      .set({
        caption: ctx.input.editedBody ?? draft.caption,
        approvalStatus: "approved",
        status: "ready",
        updatedAt: ctx.now,
      })
      .where(eq(contentDrafts.id, draft.id));

    return null;
  }

  private async approveReviewOutdatedClaims(
    ctx: ApprovalExecutionContext,
  ): Promise<{ error: string; status: number } | null> {
    if (typeof ctx.payload.draftId !== "string") {
      return null;
    }

    const [draft] = await ctx.tx
      .select()
      .from(contentDrafts)
      .where(
        and(
          eq(contentDrafts.id, ctx.payload.draftId),
          eq(contentDrafts.brandId, ctx.brandId),
        ),
      )
      .limit(1);

    if (!draft) {
      return null;
    }

    const factId =
      typeof ctx.payload.factId === "string" ? ctx.payload.factId : null;
    const newVersion =
      typeof ctx.payload.newVersion === "number"
        ? ctx.payload.newVersion
        : null;

    if (factId && newVersion) {
      await ctx.tx
        .update(draftFactLinks)
        .set({
          factVersionUsed: newVersion,
          status: "bersumber",
        })
        .where(
          and(
            eq(draftFactLinks.draftId, draft.id),
            eq(draftFactLinks.factId, factId),
            eq(draftFactLinks.brandId, ctx.brandId),
          ),
        );
    }

    const remainingLinks = await ctx.tx
      .select({ status: draftFactLinks.status })
      .from(draftFactLinks)
      .where(
        and(
          eq(draftFactLinks.draftId, draft.id),
          eq(draftFactLinks.brandId, ctx.brandId),
        ),
      );

    const nextClaimStatus = computeOverallClaimStatus(remainingLinks);

    await ctx.tx
      .update(contentDrafts)
      .set({
        caption: ctx.input.editedBody ?? draft.caption,
        claimStatus: nextClaimStatus,
        status: nextClaimStatus === "bersumber" ? "ready" : "on_hold",
        approvalStatus:
          nextClaimStatus === "bersumber" ? "approved" : "pending",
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

    if (conv.channel === "whatsapp") {
      const waPolicy = this.guardrails.evaluateWhatsappReplyPolicy({
        lastInboundAt: conv.lastInboundAt,
        templateName:
          ctx.input.templateName ??
          (typeof ctx.payload.templateName === "string"
            ? ctx.payload.templateName
            : null),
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

    await ctx.tx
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
        idempotencyKey: `approval:${ctx.approval.id}`,
        createdAt: ctx.now,
      })
      .onConflictDoNothing();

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

    await ctx.tx
      .insert(messages)
      .values({
        brandId: ctx.brandId,
        conversationId: convId,
        direction: "outbound",
        body: finalBody,
        riskLevel: "sensitif",
        factIds,
        idempotencyKey: `outreach:${ctx.approval.id}`,
        createdAt: ctx.now,
      })
      .onConflictDoNothing();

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
