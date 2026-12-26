import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { brands, executionTraces } from "@/db/schema";
import {
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { crisisToggleSchema } from "@/lib/validations/brand";

const brandIdParamSchema = z.uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!brandIdParamSchema.safeParse(id).success) {
    return NextResponse.json({ error: "ID brand tidak valid." }, { status: 400 });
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

  const parsed = crisisToggleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload Tombol Krisis tidak valid." },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak ditemukan atau tidak dapat diakses." },
      { status: 404 }
    );
  }

  const startedAt = Date.now();
  const updated = await getDbTx().transaction(async (tx) => {
    const [brand] = await tx
      .update(brands)
      .set({
        automationPaused: parsed.data.automationPaused,
        updatedAt: new Date(),
      })
      .where(eq(brands.id, id))
      .returning({
        id: brands.id,
        automationPaused: brands.automationPaused,
      });

    await tx.insert(executionTraces).values({
      brandId: id,
      runId: `crisis-${randomBytes(4).toString("hex")}`,
      toolName: "pause_automation",
      inputJson: {
        automationPaused: parsed.data.automationPaused,
        reason: parsed.data.reason ?? null,
        actorType: session.isGuest ? "guest" : "user",
      },
      outputJson: {
        automationPaused: brand.automationPaused,
      },
      latencyMs: Date.now() - startedAt,
    });

    return brand;
  });

  return NextResponse.json(updated);
}

