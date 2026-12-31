import { NextResponse } from "next/server";
import { z } from "zod";

import { decideRule, listRules, proposeRules } from "@/lib/rules/corrections";
import { ApiController } from "@/lib/server/api-handler";

const decisionSchema = z.object({
  ruleId: z.uuid("ID aturan tidak valid."),
  status: z.enum(["active", "dismissed"]),
});

export async function POST() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "rules:propose",
        limit: 5,
        windowMs: 5 * 60 * 1000,
        message: "Batas permintaan usulan aturan tercapai. Tunggu sebentar.",
      },
      guestQuota: {
        action: "ai_agent",
        message: "Kuota harian agen untuk sesi tamu telah tercapai.",
      },
    });
    const result = await proposeRules(brand.id);
    return NextResponse.json({ ...result, rules: await listRules(brand.id) });
  });
}

export async function PATCH(request: Request) {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand();
    const input = ApiController.validate(
      decisionSchema,
      await ApiController.parseJsonBody(request),
      "Keputusan aturan tidak valid.",
    );
    await decideRule(brand.id, input.ruleId, input.status);
    return NextResponse.json({ rules: await listRules(brand.id) });
  });
}
