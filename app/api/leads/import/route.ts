import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { brandFacts, executionTraces, leads } from "@/db/schema";
import { scoreLeadWithAgent } from "@/lib/agents/lead-scorer";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { parseLeadsCsv } from "@/lib/leads/csv-parser";
import { getLeadsForBrand } from "@/lib/leads/queries";
import { scoreLeadCandidate } from "@/lib/leads/scoring";
import { csvImportSchema } from "@/lib/validations/leads";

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

  const parsed = csvImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi CSV gagal.",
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

  const csvResult = parseLeadsCsv(parsed.data.csvText, {
    emails: existingLeads
      .map((l) => l.contactEmail)
      .filter((v): v is string => Boolean(v)),
    phones: existingLeads
      .map((l) => l.contactPhone)
      .filter((v): v is string => Boolean(v)),
  });

  const startedAt = Date.now();
  const scoringContext = {
    brandName: activeBrand.name,
    industry: activeBrand.industry,
    targetAudience: activeBrand.targetAudience,
    toneOfVoice: activeBrand.toneOfVoice,
    facts,
  };

  let importedCount = 0;
  let aiScoredCount = 0;
  if (csvResult.rows.length > 0) {
    // Score up to 5 imported rows with Gemini to keep CSV imports fast and within quota.
    const scoredRows = await Promise.all(
      csvResult.rows.map(async (row, index) => {
        if (index < 5) {
          const scored = await scoreLeadWithAgent(
            {
              companyName: row.companyName,
              contactEmail: row.contactEmail,
              contactPhone: row.contactPhone,
              sourceUrl: row.sourceUrl,
            },
            scoringContext,
          );
          if (scored.mode === "agent_gemini") {
            aiScoredCount += 1;
          }
          return {
            brandId: activeBrand.id,
            companyName: row.companyName,
            contactEmail: row.contactEmail,
            contactPhone: row.contactPhone,
            sourceUrl: row.sourceUrl,
            score: scored.score,
            scoreReason: scored.reason,
          };
        }
        const scored = scoreLeadCandidate(
          {
            companyName: row.companyName,
            contactEmail: row.contactEmail,
            contactPhone: row.contactPhone,
            sourceUrl: row.sourceUrl,
          },
          scoringContext,
        );
        return {
          brandId: activeBrand.id,
          companyName: row.companyName,
          contactEmail: row.contactEmail,
          contactPhone: row.contactPhone,
          sourceUrl: row.sourceUrl,
          score: scored.score,
          scoreReason: scored.reason,
        };
      }),
    );

    await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(leads)
        .values(scoredRows)
        .returning({ id: leads.id });

      importedCount = inserted.length;

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `csv-${randomBytes(4).toString("hex")}`,
        toolName: "import_leads_csv",
        inputJson: {
          parsedRows: csvResult.rows.length,
          skippedDuplicates: csvResult.skippedDuplicates,
          invalidRows: csvResult.invalidRows.length,
        },
        outputJson: {
          importedCount,
          aiScoredCount,
        },
        latencyMs: Date.now() - startedAt,
      });
    });
  }

  const data = await getLeadsForBrand(activeBrand.id);

  return NextResponse.json({
    importedCount,
    skippedDuplicates: csvResult.skippedDuplicates,
    invalidRows: csvResult.invalidRows,
    leads: data.leads,
  });
}
