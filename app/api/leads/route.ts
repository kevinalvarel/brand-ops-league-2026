import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { brandFacts, executionTraces, leads } from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { normalizeEmailKey, normalizePhoneDigits } from "@/lib/leads/csv-parser";
import { getLeadsForBrand } from "@/lib/leads/queries";
import { scoreLeadCandidate } from "@/lib/leads/scoring";
import { createManualLeadSchema } from "@/lib/validations/leads";

export async function GET() {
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

  const data = await getLeadsForBrand(activeBrand.id);
  return NextResponse.json({
    brandId: activeBrand.id,
    automationPaused: activeBrand.automationPaused,
    ...data,
  });
}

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

  const parsed = createManualLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi prospek gagal.",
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
  const [existingLeads, facts] = await Promise.all([
    db
      .select({
        contactEmail: leads.contactEmail,
        contactPhone: leads.contactPhone,
      })
      .from(leads)
      .where(eq(leads.brandId, activeBrand.id)),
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

  const emailNorm = normalizeEmailKey(parsed.data.contactEmail);
  const phoneDigits = normalizePhoneDigits(parsed.data.contactPhone);

  const duplicate = existingLeads.some((row) => {
    if (emailNorm && normalizeEmailKey(row.contactEmail) === emailNorm) {
      return true;
    }
    if (
      phoneDigits.length >= 6 &&
      normalizePhoneDigits(row.contactPhone) === phoneDigits
    ) {
      return true;
    }
    return false;
  });

  if (duplicate) {
    return NextResponse.json(
      {
        error:
          "Kontak dengan email atau nomor telepon tersebut sudah terdaftar pada brand ini.",
      },
      { status: 409 }
    );
  }

  const scored = scoreLeadCandidate(
    {
      companyName: parsed.data.companyName,
      contactEmail: parsed.data.contactEmail || null,
      contactPhone: parsed.data.contactPhone || null,
      sourceUrl: parsed.data.sourceUrl || null,
      contextText: parsed.data.notes,
    },
    {
      brandName: activeBrand.name,
      industry: activeBrand.industry,
      targetAudience: activeBrand.targetAudience,
      toneOfVoice: activeBrand.toneOfVoice,
      facts,
    },
    parsed.data.notes
  );

  const startedAt = Date.now();
  const createdId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(leads)
      .values({
        brandId: activeBrand.id,
        companyName: parsed.data.companyName,
        contactEmail: parsed.data.contactEmail || null,
        contactPhone: parsed.data.contactPhone || null,
        sourceUrl: parsed.data.sourceUrl || null,
        score: scored.score,
        scoreReason: scored.reason,
      })
      .returning({ id: leads.id });

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `lead-${randomBytes(4).toString("hex")}`,
      toolName: "score_lead",
      inputJson: {
        source: "manual",
        companyName: parsed.data.companyName,
      },
      outputJson: {
        leadId: inserted.id,
        score: scored.score,
      },
      latencyMs: Date.now() - startedAt,
    });

    return inserted.id;
  });

  const data = await getLeadsForBrand(activeBrand.id);
  const lead = data.leads.find((item) => item.id === createdId) ?? null;

  return NextResponse.json({ lead }, { status: 201 });
}
