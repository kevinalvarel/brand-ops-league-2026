import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import {
  approvalRequests,
  brands,
  campaigns,
  contentDrafts,
  conversations,
  draftFactLinks,
  executionTraces,
  messages,
} from "@/db/schema";
import { getApprovalsForBrand } from "@/lib/approvals/queries";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { evaluateWhatsappReplyPolicy } from "@/lib/guardrails/policy";
import { approvalDecisionSchema } from "@/lib/validations/approvals";
import { computeOverallClaimStatus } from "@/lib/validations/content";

const approvalIdSchema = z.uuid();

export async function POST(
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

  const { id: approvalId } = await context.params;
  if (!approvalIdSchema.safeParse(approvalId).success) {
    return NextResponse.json(
      { error: "ID persetujuan tidak valid." },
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

  const parsed = approvalDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi keputusan persetujuan gagal.",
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
  const [[brandRow], [approval]] = await Promise.all([
    db
      .select({ id: brands.id, automationPaused: brands.automationPaused })
      .from(brands)
      .where(eq(brands.id, activeBrand.id))
      .limit(1),
    db
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.id, approvalId),
          eq(approvalRequests.brandId, activeBrand.id)
        )
      )
      .limit(1),
  ]);

  if (!brandRow || !approval) {
    return NextResponse.json(
      { error: "Permintaan persetujuan tidak ditemukan." },
      { status: 404 }
    );
  }

  if (approval.status !== "pending") {
    return NextResponse.json(
      { error: "Permintaan persetujuan ini sudah diproses sebelumnya." },
      { status: 409 }
    );
  }

  const { decision, editedBody, editedSubject, templateName, reason } =
    parsed.data;
  const payload = (approval.payloadJson ?? {}) as Record<string, unknown>;
  const now = new Date();
  const startedAt = Date.now();

  if (decision === "approved" && brandRow.automationPaused) {
    return NextResponse.json(
      {
        error:
          "Crisis Lock aktif: Tombol Krisis sedang menahan seluruh persetujuan eksekusi. Nonaktifkan Tombol Krisis di header terlebih dahulu.",
      },
      { status: 409 }
    );
  }

  const outcome = await db.transaction(async (tx) => {
    if (decision === "rejected") {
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
              eq(contentDrafts.brandId, activeBrand.id)
            )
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
              eq(campaigns.brandId, activeBrand.id)
            )
          );
      }

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `appr-${randomBytes(4).toString("hex")}`,
        toolName: "approval_decision",
        approvalId: approval.id,
        inputJson: { actionType: approval.actionType, decision },
        outputJson: { status: "rejected" },
        latencyMs: Date.now() - startedAt,
      });

      return { error: null as string | null, status: 200 };
    }

    // Approved flow with action-specific server-side guardrails
    if (
      approval.actionType === "publish_post" &&
      typeof payload.draftId === "string"
    ) {
      const [draft] = await tx
        .select()
        .from(contentDrafts)
        .where(
          and(
            eq(contentDrafts.id, payload.draftId),
            eq(contentDrafts.brandId, activeBrand.id)
          )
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

      await tx
        .update(contentDrafts)
        .set({
          caption: editedBody ?? draft.caption,
          approvalStatus: "approved",
          status: "ready",
          updatedAt: now,
        })
        .where(eq(contentDrafts.id, draft.id));
    } else if (
      approval.actionType === "review_outdated_claims" &&
      typeof payload.draftId === "string"
    ) {
      const [draft] = await tx
        .select()
        .from(contentDrafts)
        .where(
          and(
            eq(contentDrafts.id, payload.draftId),
            eq(contentDrafts.brandId, activeBrand.id)
          )
        )
        .limit(1);

      if (draft) {
        const factId =
          typeof payload.factId === "string" ? payload.factId : null;
        const newVersion =
          typeof payload.newVersion === "number" ? payload.newVersion : null;

        if (factId && newVersion) {
          await tx
            .update(draftFactLinks)
            .set({
              factVersionUsed: newVersion,
              status: "bersumber",
            })
            .where(
              and(
                eq(draftFactLinks.draftId, draft.id),
                eq(draftFactLinks.factId, factId),
                eq(draftFactLinks.brandId, activeBrand.id)
              )
            );
        }

        const remainingLinks = await tx
          .select({ status: draftFactLinks.status })
          .from(draftFactLinks)
          .where(
            and(
              eq(draftFactLinks.draftId, draft.id),
              eq(draftFactLinks.brandId, activeBrand.id)
            )
          );

        const nextClaimStatus = computeOverallClaimStatus(remainingLinks);

        await tx
          .update(contentDrafts)
          .set({
            caption: editedBody ?? draft.caption,
            claimStatus: nextClaimStatus,
            status:
              nextClaimStatus === "bersumber" ? "ready" : "on_hold",
            approvalStatus:
              nextClaimStatus === "bersumber" ? "approved" : "pending",
            updatedAt: now,
          })
          .where(eq(contentDrafts.id, draft.id));
      }
    } else if (
      approval.actionType === "send_message" &&
      typeof payload.conversationId === "string"
    ) {
      const [conv] = await tx
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.id, payload.conversationId),
            eq(conversations.brandId, activeBrand.id)
          )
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
        const waPolicy = evaluateWhatsappReplyPolicy({
          lastInboundAt: conv.lastInboundAt,
          templateName:
            templateName ??
            (typeof payload.templateName === "string"
              ? payload.templateName
              : null),
          now,
        });
        if (!waPolicy.allowed) {
          return {
            error: waPolicy.reason ?? "Jendela 24 jam WhatsApp Business sudah berakhir.",
            status: 409,
          };
        }
      }

      const finalBody =
        editedBody ?? (typeof payload.body === "string" ? payload.body : "");
      const factIds = Array.isArray(payload.factIds)
        ? payload.factIds.filter((id): id is string => typeof id === "string")
        : [];

      await tx
        .insert(messages)
        .values({
          brandId: activeBrand.id,
          conversationId: conv.id,
          direction: "outbound",
          body: finalBody,
          riskLevel:
            payload.riskLevel === "aman" ||
            payload.riskLevel === "berisiko" ||
            payload.riskLevel === "sensitif"
              ? payload.riskLevel
              : "sensitif",
          factIds,
          idempotencyKey: `approval:${approval.id}`,
          createdAt: now,
        })
        .onConflictDoNothing();

      await tx
        .update(conversations)
        .set({ updatedAt: now })
        .where(eq(conversations.id, conv.id));
    } else if (
      approval.actionType === "send_outreach" &&
      typeof payload.leadId === "string"
    ) {
      const channel = payload.channel === "whatsapp" ? "whatsapp" : "email";
      const [existingConv] = await tx
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.brandId, activeBrand.id),
            eq(conversations.leadId, payload.leadId),
            eq(conversations.channel, channel)
          )
        )
        .limit(1);

      if (existingConv?.optOut) {
        return {
          error:
            "Opt-out Lock aktif: kontak prospek ini berstatus opt-out.",
          status: 409,
        };
      }

      const convId =
        existingConv?.id ??
        (
          await tx
            .insert(conversations)
            .values({
              brandId: activeBrand.id,
              leadId: payload.leadId,
              channel,
              optOut: false,
              automationEnabled: true,
              escalatedToHuman: false,
              updatedAt: now,
            })
            .returning({ id: conversations.id })
        )[0].id;

      const finalBody =
        editedBody ?? (typeof payload.body === "string" ? payload.body : "");
      const factIds = Array.isArray(payload.factIds)
        ? payload.factIds.filter((id): id is string => typeof id === "string")
        : [];

      await tx
        .insert(messages)
        .values({
          brandId: activeBrand.id,
          conversationId: convId,
          direction: "outbound",
          body: finalBody,
          riskLevel: "sensitif",
          factIds,
          idempotencyKey: `outreach:${approval.id}`,
          createdAt: now,
        })
        .onConflictDoNothing();
    } else if (
      approval.actionType === "plan_campaign" &&
      typeof payload.campaignId === "string"
    ) {
      await tx
        .update(campaigns)
        .set({ status: "active", updatedAt: now })
        .where(
          and(
            eq(campaigns.id, payload.campaignId),
            eq(campaigns.brandId, activeBrand.id)
          )
        );
    }

    await tx
      .update(approvalRequests)
      .set({
        status: "approved",
        reviewedBy: session.user?.id ?? null,
        reviewedAt: now,
        payloadJson: {
          ...payload,
          ...(editedBody ? { body: editedBody } : {}),
          ...(editedSubject ? { subject: editedSubject } : {}),
        },
      })
      .where(eq(approvalRequests.id, approval.id));

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `appr-${randomBytes(4).toString("hex")}`,
      toolName: "approval_decision",
      approvalId: approval.id,
      inputJson: { actionType: approval.actionType, decision },
      outputJson: { status: "approved" },
      latencyMs: Date.now() - startedAt,
    });

    return { error: null as string | null, status: 200 };
  });

  if (outcome.error) {
    return NextResponse.json(
      { error: outcome.error },
      { status: outcome.status }
    );
  }

  const approvals = await getApprovalsForBrand(activeBrand.id);
  const updated = approvals.find((item) => item.id === approval.id) ?? null;

  return NextResponse.json({ approval: updated, approvals });
}

