import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import {
  approvalRequests,
  attributionLinks,
  brandFacts,
  brands,
  conversations,
  executionTraces,
  leads,
  messages,
} from "@/db/schema";
import { draftOutreachWithAgent } from "@/lib/agents/lead-scorer";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getLeadsForBrand } from "@/lib/leads/queries";
import { leadOutreachRequestSchema } from "@/lib/validations/leads";

const leadIdSchema = z.uuid();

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

  const { id: leadId } = await context.params;
  if (!leadIdSchema.safeParse(leadId).success) {
    return NextResponse.json({ error: "ID prospek tidak valid." }, { status: 400 });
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

  const parsed = leadOutreachRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi draf outreach gagal.",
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
  const [[brandRow], [lead], facts] = await Promise.all([
    db
      .select({
        id: brands.id,
        name: brands.name,
        toneOfVoice: brands.toneOfVoice,
        automationPaused: brands.automationPaused,
      })
      .from(brands)
      .where(eq(brands.id, activeBrand.id))
      .limit(1),
    db
      .select()
      .from(leads)
      .where(and(eq(leads.id, leadId), eq(leads.brandId, activeBrand.id)))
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
      .where(eq(brandFacts.brandId, activeBrand.id))
      .orderBy(asc(brandFacts.category)),
  ]);

  if (!brandRow || !lead) {
    return NextResponse.json(
      { error: "Prospek tidak ditemukan." },
      { status: 404 }
    );
  }

  const startedAt = Date.now();
  const now = new Date();
  const input = parsed.data;

  if (input.action === "generate") {
    let attributionCode: string | null = null;
    if (lead.attributionLinkId) {
      const [attr] = await db
        .select({ code: attributionLinks.code })
        .from(attributionLinks)
        .where(eq(attributionLinks.id, lead.attributionLinkId))
        .limit(1);
      attributionCode = attr?.code ?? null;
    }

    const draft = await draftOutreachWithAgent({
      companyName: lead.companyName,
      channel: input.channel,
      brandName: brandRow.name,
      toneOfVoice: brandRow.toneOfVoice,
      facts,
      attributionCode,
      scoreReason: lead.scoreReason,
    });

    await db.transaction(async (tx) => {
      const [createdApproval] = await tx
        .insert(approvalRequests)
        .values({
          brandId: activeBrand.id,
          actionType: "send_outreach",
          payloadJson: {
            leadId: lead.id,
            companyName: lead.companyName,
            channel: input.channel,
            subject: input.channel === "email" ? draft.subject : null,
            body: draft.body,
            factIds: draft.citedFacts.map((f) => f.id),
          },
          status: "pending",
        })
        .returning({ id: approvalRequests.id });

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `outreach-${randomBytes(4).toString("hex")}`,
        toolName: "prepare_outreach",
        approvalId: createdApproval.id,
        inputJson: {
          leadId: lead.id,
          channel: input.channel,
        },
        outputJson: {
          factCount: draft.citedFacts.length,
          status: "pending",
          drafterMode: draft.mode,
          model: draft.model,
        },
        latencyMs: Date.now() - startedAt,
      });
    });
  } else {
    const [approval] = await db
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.id, input.approvalId),
          eq(approvalRequests.brandId, activeBrand.id)
        )
      )
      .limit(1);

    if (
      !approval ||
      approval.actionType !== "send_outreach" ||
      approval.status !== "pending"
    ) {
      return NextResponse.json(
        { error: "Draf outreach tidak ditemukan atau sudah diproses." },
        { status: 404 }
      );
    }

    const payload = approval.payloadJson as {
      leadId?: string;
      channel?: "email" | "whatsapp";
      subject?: string | null;
      body?: string;
      factIds?: string[];
    };

    if (payload.leadId !== lead.id) {
      return NextResponse.json(
        { error: "Draf tidak cocok dengan prospek ini." },
        { status: 400 }
      );
    }

    if (input.action === "approve_and_send") {
      if (brandRow.automationPaused) {
        return NextResponse.json(
          {
            error:
              "Tombol Krisis aktif. Nonaktifkan Tombol Krisis di header sebelum mengirim outreach.",
          },
          { status: 409 }
        );
      }

      const finalBody = (input.body ?? payload.body ?? "").trim();
      const channel = payload.channel === "whatsapp" ? "whatsapp" : "email";
      const factIds = Array.isArray(payload.factIds) ? payload.factIds : [];

      const txOutcome = await db
        .transaction(async (tx) => {
          const [existingConv] = await tx
            .select({ id: conversations.id, optOut: conversations.optOut })
            .from(conversations)
            .where(
              and(
                eq(conversations.brandId, activeBrand.id),
                eq(conversations.leadId, lead.id),
                eq(conversations.channel, channel)
              )
            )
            .limit(1);

          if (existingConv?.optOut) {
            return "LEAD_OPT_OUT" as const;
          }

          await tx
            .update(approvalRequests)
            .set({
              status: "approved",
              reviewedBy: session.user?.id ?? null,
              reviewedAt: now,
              payloadJson: {
                ...payload,
                subject: input.subject ?? payload.subject ?? null,
                body: finalBody,
              },
            })
            .where(eq(approvalRequests.id, approval.id));

          const convId =
            existingConv?.id ??
            (
              await tx
                .insert(conversations)
                .values({
                  brandId: activeBrand.id,
                  leadId: lead.id,
                  channel,
                  optOut: false,
                  automationEnabled: true,
                  escalatedToHuman: false,
                  updatedAt: now,
                })
                .returning({ id: conversations.id })
            )[0].id;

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

          await tx.insert(executionTraces).values({
            brandId: activeBrand.id,
            runId: `outreach-${randomBytes(4).toString("hex")}`,
            toolName: "send_message",
            approvalId: approval.id,
            inputJson: {
              leadId: lead.id,
              channel,
            },
            outputJson: {
              sent: true,
              conversationId: convId,
            },
            latencyMs: Date.now() - startedAt,
          });

          return "SENT" as const;
        });

      if (txOutcome === "LEAD_OPT_OUT") {
        return NextResponse.json(
          {
            error:
              "Kontak prospek ini berstatus opt-out dan tidak diperbolehkan menerima pesan outreach.",
          },
          { status: 409 }
        );
      }
    } else if (input.action === "edit_draft") {
      await db.transaction(async (tx) => {
        await tx
          .update(approvalRequests)
          .set({
            payloadJson: {
              ...payload,
              subject: input.subject ?? payload.subject ?? null,
              body: input.body!,
            },
          })
          .where(eq(approvalRequests.id, approval.id));

        await tx.insert(executionTraces).values({
          brandId: activeBrand.id,
          runId: `outreach-${randomBytes(4).toString("hex")}`,
          toolName: "edit_outreach_draft",
          approvalId: approval.id,
          inputJson: { leadId: lead.id },
          outputJson: { edited: true },
          latencyMs: Date.now() - startedAt,
        });
      });
    } else if (input.action === "reject") {
      await db.transaction(async (tx) => {
        await tx
          .update(approvalRequests)
          .set({
            status: "rejected",
            reviewedBy: session.user?.id ?? null,
            reviewedAt: now,
          })
          .where(eq(approvalRequests.id, approval.id));

        await tx.insert(executionTraces).values({
          brandId: activeBrand.id,
          runId: `outreach-${randomBytes(4).toString("hex")}`,
          toolName: "reject_outreach_draft",
          approvalId: approval.id,
          inputJson: { leadId: lead.id },
          outputJson: { status: "rejected" },
          latencyMs: Date.now() - startedAt,
        });
      });
    }
  }

  const data = await getLeadsForBrand(activeBrand.id);
  const updatedLead = data.leads.find((item) => item.id === lead.id) ?? null;

  return NextResponse.json({ lead: updatedLead });
}
