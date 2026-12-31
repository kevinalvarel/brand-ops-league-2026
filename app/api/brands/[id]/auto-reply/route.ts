import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { brands } from "@/db/schema";
import { ApiController } from "@/lib/server/api-handler";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";
import { autoReplyConsentSchema } from "@/lib/validations/messaging";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID brand tidak valid.");
    const input = ApiController.validate(
      autoReplyConsentSchema,
      await ApiController.parseJsonBody(request),
      "Payload aturan balas otomatis tidak valid.",
    );
    await ApiController.requireBrandAccess(id);

    const approvedAt = input.approved ? new Date() : null;
    await getDbTx().transaction(async (tx) => {
      await tx
        .update(brands)
        .set({ autoReplyApprovedAt: approvedAt, updatedAt: new Date() })
        .where(eq(brands.id, id));
      await defaultExecutionTracer.record(
        {
          brandId: id,
          runPrefix: "brand",
          toolName: "approve_auto_reply_rules",
          inputJson: { approved: input.approved },
          outputJson: { approvedAt: approvedAt?.toISOString() ?? null },
        },
        tx,
      );
    });

    return NextResponse.json({
      autoReplyApprovedAt: approvedAt?.toISOString() ?? null,
    });
  });
}
