import { and, eq, isNull } from "drizzle-orm";

import type { AppTransaction } from "@/db";
import { attributionLinks, executionTraces, leads } from "@/db/schema";

/** Finds a tracked-link code in "ref:li-1a2b3c", "/r/code" or "/kontak/code". */
export function findAttributionCode(text: string): string | null {
  const match = text.match(
    /(?:\bref\s*[:=]\s*|\/r\/|\/kontak\/)([a-z0-9]+(?:-[a-z0-9]+)+)/i,
  );
  return match ? match[1].toLowerCase() : null;
}

/** First touch wins: a lead already tied to a link keeps it. */
export async function linkLeadToAttribution(
  tx: AppTransaction,
  brandId: string,
  leadId: string,
  code: string,
): Promise<boolean> {
  const [link] = await tx
    .select({ id: attributionLinks.id })
    .from(attributionLinks)
    .where(
      and(
        eq(attributionLinks.brandId, brandId),
        eq(attributionLinks.code, code),
      ),
    )
    .limit(1);
  if (!link) return false;

  const updated = await tx
    .update(leads)
    .set({ attributionLinkId: link.id, updatedAt: new Date() })
    .where(
      and(
        eq(leads.id, leadId),
        eq(leads.brandId, brandId),
        isNull(leads.attributionLinkId),
      ),
    )
    .returning({ id: leads.id });
  if (updated.length === 0) return false;

  await tx.insert(executionTraces).values({
    brandId,
    runId: `attr-${link.id.slice(0, 8)}`,
    toolName: "trace_attribution",
    inputJson: { code, leadId },
    outputJson: { linked: true },
    latencyMs: 0,
  });
  return true;
}
