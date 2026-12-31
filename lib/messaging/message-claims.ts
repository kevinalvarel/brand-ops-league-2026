import "server-only";

import { getDb } from "@/db";
import { defaultClaimCheckerAgent } from "@/lib/agents/claim-checker";
import { loadStudioFacts } from "@/lib/claims/draft-claims";
import { ConflictError } from "@/lib/server/errors";

/** Blocks an outgoing message with unsourced claims unless the user endorses them. */
export async function assertMessageClaims(
  brandId: string,
  body: string,
  endorseClaims: boolean | undefined,
): Promise<void> {
  if (endorseClaims) return;

  const facts = await loadStudioFacts(getDb(), brandId);
  const outcome = await defaultClaimCheckerAgent.run({ caption: body, facts });
  const problems = outcome.claims.filter(
    (claim) => claim.status !== "bersumber",
  );
  if (problems.length === 0) return;

  const list = problems.map((claim) => `"${claim.claimText}"`).join(", ");
  throw new ConflictError(
    `Pesan memuat klaim yang belum bersumber: ${list}. Perbaiki teksnya atau sahkan klaim tersebut.`,
    { needsEndorsement: true },
  );
}
