import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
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
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getInboxThreadsForBrand } from "@/lib/inbox/queries";
import { simulateInboundSchema } from "@/lib/validations/inbox";

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = simulateInboundSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi simulasi pesan masuk gagal.",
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
  const [[brandRow], factRows] = await Promise.all([
    db
      .select({
        id: brands.id,
        automationPaused: brands.automationPaused,
      })
      .from(brands)
      .where(eq(brands.id, activeBrand.id))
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
      .orderBy(asc(brandFacts.category), asc(brandFacts.key)),
  ]);

  if (!brandRow) {
    return NextResponse.json(
      { error: "Brand tidak ditemukan." },
      { status: 404 }
    );
  }

  const startedAt = Date.now();
  const classification = await classifyInboundWithAgent({
    messageText: parsed.data.message,
    channel: parsed.data.channel,
    brandName: activeBrand.name,
    toneOfVoice: activeBrand.toneOfVoice,
    facts: factRows,
    presetTier: parsed.data.presetTier,
  });
  const now = new Date();
  const citedFactIds = classification.citedFacts.map((f) => f.id);

  const createdConversationId = await db.transaction(async (tx) => {
    const [lead] = await tx
      .insert(leads)
      .values({
        brandId: activeBrand.id,
        companyName: parsed.data.companyName,
        score:
          classification.riskLevel === "sensitif"
            ? 80
            : classification.riskLevel === "aman"
              ? 65
              : 40,
        scoreReason: `Simulasi webhook (${parsed.data.channel}): klasifikasi ${classification.riskLevel}.`,
      })
      .returning({ id: leads.id });

    const isRisky = classification.riskLevel === "berisiko";
    const [conv] = await tx
      .insert(conversations)
      .values({
        brandId: activeBrand.id,
        leadId: lead.id,
        channel: parsed.data.channel,
        optOut: false,
        automationEnabled: !isRisky,
        escalatedToHuman: isRisky,
        lastInboundAt: now,
        updatedAt: now,
      })
      .returning({ id: conversations.id });

    await tx.insert(messages).values({
      brandId: activeBrand.id,
      conversationId: conv.id,
      direction: "inbound",
      body: parsed.data.message,
      riskLevel: classification.riskLevel,
      factIds: citedFactIds,
      createdAt: now,
    });

    if (
      classification.riskLevel === "aman" &&
      classification.draftBody &&
      !brandRow.automationPaused
    ) {
      await tx.insert(messages).values({
        brandId: activeBrand.id,
        conversationId: conv.id,
        direction: "outbound",
        body: classification.draftBody,
        riskLevel: "aman",
        factIds: citedFactIds,
        idempotencyKey: `sim-auto:${conv.id}`,
        createdAt: new Date(now.getTime() + 1000),
      });
    } else if (
      classification.riskLevel === "sensitif" &&
      classification.draftBody
    ) {
      await tx.insert(approvalRequests).values({
        brandId: activeBrand.id,
        actionType: "send_message",
        payloadJson: {
          conversationId: conv.id,
          body: classification.draftBody,
          riskLevel: "sensitif",
          factIds: citedFactIds,
        },
        status: "pending",
      });
    }

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `sim-${randomBytes(4).toString("hex")}`,
      toolName: "classify_inbound_message",
      inputJson: {
        channel: parsed.data.channel,
        companyName: parsed.data.companyName,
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
      latencyMs: Date.now() - startedAt,
    });

    return conv.id;
  });

  const threads = await getInboxThreadsForBrand(activeBrand.id);
  const thread = threads.find((t) => t.id === createdConversationId) ?? null;

  return NextResponse.json({ thread }, { status: 201 });
}

