import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { runDueFollowUps } from "@/lib/follow-ups/follow-up-service";
import { runDuePublishJobs } from "@/lib/publisher/scheduler";

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: "CRON_SECRET belum dikonfigurasi di server." },
      { status: 503 },
    );
  }
  const header = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(header), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
  }
  return NextResponse.json({
    ...(await runDuePublishJobs()),
    followUps: await runDueFollowUps(),
  });
}
