import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { executionTraces, leads } from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";

const leadIdSchema = z.uuid();

export async function DELETE(
  _request: Request,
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

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
    );
  }

  const startedAt = Date.now();
  const deleted = await getDbTx().transaction(async (tx) => {
    const [removed] = await tx
      .delete(leads)
      .where(and(eq(leads.id, leadId), eq(leads.brandId, activeBrand.id)))
      .returning({ id: leads.id, companyName: leads.companyName });

    if (!removed) {
      return null;
    }

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `lead-${randomBytes(4).toString("hex")}`,
      toolName: "delete_lead",
      inputJson: { leadId },
      outputJson: { companyName: removed.companyName },
      latencyMs: Date.now() - startedAt,
    });

    return removed;
  });

  if (!deleted) {
    return NextResponse.json(
      { error: "Prospek tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ deletedLeadId: deleted.id });
}

