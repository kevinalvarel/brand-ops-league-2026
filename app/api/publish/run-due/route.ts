import { NextResponse } from "next/server";

import { getPublisherData } from "@/lib/publisher/queries";
import { runDuePublishJobs } from "@/lib/publisher/scheduler";
import { ApiController } from "@/lib/server/api-handler";

/** The open Publisher page calls this so schedules run even without a per-minute cron. */
export async function POST() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "publish-run-due",
        limit: 10,
        windowMs: 60_000,
        message: "Pemeriksaan jadwal terlalu sering.",
      },
    });
    const result = await runDuePublishJobs({ brandId: brand.id });
    const data =
      result.published + result.failed > 0
        ? await getPublisherData(brand.id)
        : null;
    return NextResponse.json({ ...result, data });
  });
}
