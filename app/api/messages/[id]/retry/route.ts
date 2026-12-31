import { NextResponse } from "next/server";

import { retryDelivery } from "@/lib/messaging/delivery";
import { ApiController } from "@/lib/server/api-handler";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID pesan tidak valid.");
    const { brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "msg-retry",
        limit: 20,
        windowMs: 60_000,
        message: "Terlalu banyak percobaan kirim ulang. Tunggu sebentar.",
      },
    });
    await retryDelivery(brand.id, id);
    return NextResponse.json({ ok: true });
  });
}
